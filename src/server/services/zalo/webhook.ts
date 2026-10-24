/**
 * Webhook Zalo OA – docs/research/zalo-api.md mục 1.7.
 * Chữ ký: X-ZEvent-Signature = sha256(appId + rawBody + timestamp + OAsecretKey) hex.
 * Sự kiện: follow, unfollow, user_submit_info, user_send_text, user_withdraw. Xử lý idempotent (upsert).
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../../context';
import { guardians, zaloFollowers } from '../../db/schema';
import { normalizePhoneVN, parseJson } from '../../lib/util';
import { listGuardianRows } from '../students';
import {
  autoMatchByPhone,
  findGuardianByPhone,
  findStudentByCodeAnyClass,
  getFollower,
  linkFollowerToGuardian,
  removeFollower,
  upsertFollower,
} from './followers';

export function signEvent(rawBody: string, appId: string, oaSecretKey: string, timestamp?: string): string {
  const ts = timestamp ?? String((parseJson<{ timestamp?: unknown }>(rawBody, {}).timestamp ?? '') as string);
  return createHash('sha256').update(appId + rawBody + ts + oaSecretKey).digest('hex');
}

/** So sánh chữ ký hằng thời gian; header rỗng/sai độ dài → false */
export function verifySignature(rawBody: string, header: string | undefined | null, appId: string, oaSecretKey: string): boolean {
  if (!header) return false;
  const expected = signEvent(rawBody, appId, oaSecretKey);
  const given = header.trim().toLowerCase();
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(given, 'utf8'));
}

export interface WebhookOutcome {
  event: string;
  userId: string | null;
  /** phụ huynh được ghép (nếu có) */
  guardianId: number | null;
  handled: boolean;
}

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

/** user_id của người dùng trong các dạng payload khác nhau */
export function eventUserId(ev: Obj): string {
  return str(asObj(ev.follower).id) || str(asObj(ev.sender).id) || str(ev.user_id) || '';
}

/** Cú pháp phụ huynh nhắn mã học sinh: "#HS001", "# hs001", "#HS001 Nguyễn Văn A" */
export function parseStudentCodeCommand(text: string): string | null {
  const m = /^\s*#\s*([A-Za-z0-9_.-]{1,30})/.exec(text ?? '');
  return m?.[1] ? m[1].toUpperCase() : null;
}

/** Ghép follower với phụ huynh chính của học sinh có mã `code` (mọi lớp) */
function linkByStudentCode(ctx: AppContext, userId: string, code: string, now: string): number | null {
  const st = findStudentByCodeAnyClass(ctx.db, code) ?? findStudentByCodeAnyClass(ctx.db, code.toLowerCase());
  if (!st) return null;
  const gs = listGuardianRows(ctx.db, st.id);
  const g = gs.find((x) => x.isPrimary) ?? gs[0];
  if (!g) return null;
  linkFollowerToGuardian(ctx.db, userId, g.id, now);
  return g.id;
}

/** Xử lý một sự kiện webhook (đã parse JSON). Không ném lỗi với payload lạ – trả handled=false. */
export function handleEvent(ctx: AppContext, event: unknown): WebhookOutcome {
  const ev = asObj(event);
  const name = str(ev.event_name);
  const userId = eventUserId(ev);
  const now = ctx.now().toISOString();
  const out: WebhookOutcome = { event: name, userId: userId || null, guardianId: null, handled: false };
  if (!name || !userId) return out;

  switch (name) {
    case 'follow': {
      const row = upsertFollower(ctx.db, { userId, syncedAt: now });
      out.guardianId = row.guardianId;
      if (row.guardianId === null && row.phone) out.guardianId = autoMatchByPhone(ctx.db, userId, row.phone, now);
      out.handled = true;
      return out;
    }
    case 'unfollow': {
      // giữ bản ghi (SĐT đã chia sẻ) nhưng bỏ ghép – OA không còn gửi được cho người này
      if (getFollower(ctx.db, userId)) linkFollowerToGuardian(ctx.db, userId, null, now);
      else ctx.db.update(guardians).set({ zaloUserId: null }).where(eq(guardians.zaloUserId, userId)).run();
      out.handled = true;
      return out;
    }
    case 'user_submit_info': {
      const info = asObj(ev.info);
      const phone = normalizePhoneVN(str(info.phone));
      const name2 = str(info.name);
      const row = upsertFollower(ctx.db, { userId, phone, displayName: name2, syncedAt: now });
      out.guardianId = row.guardianId;
      if (phone) {
        const g = findGuardianByPhone(ctx.db, phone);
        if (g && g.id !== row.guardianId) {
          linkFollowerToGuardian(ctx.db, userId, g.id, now);
          out.guardianId = g.id;
        }
      }
      out.handled = true;
      return out;
    }
    case 'user_send_text': {
      const text = str(asObj(ev.message).text);
      const code = parseStudentCodeCommand(text);
      const row = upsertFollower(ctx.db, { userId, syncedAt: now });
      out.guardianId = row.guardianId;
      if (code) {
        const gid = linkByStudentCode(ctx, userId, code, now);
        if (gid !== null) out.guardianId = gid;
      }
      out.handled = true;
      return out;
    }
    case 'user_withdraw': {
      removeFollower(ctx.db, userId);
      out.handled = true;
      return out;
    }
    default: {
      // sự kiện khác có sender (user_send_image, user_seen_message, ...) → chỉ cập nhật mốc tương tác nếu đã biết người này
      if (getFollower(ctx.db, userId)) {
        ctx.db.update(zaloFollowers).set({ syncedAt: now }).where(eq(zaloFollowers.userId, userId)).run();
      }
      return out;
    }
  }
}
