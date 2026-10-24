/**
 * Người quan tâm OA (zalo_followers) và ánh xạ phụ huynh ↔ user_id.
 * Dùng chung cho webhook, đồng bộ (sync) và ghép tay.
 */
import { and, asc, desc, eq, ne, or } from 'drizzle-orm';
import type { AppContext } from '../../context';
import type { DbOrTx } from '../../lib/db';
import { guardians, students, zaloFollowers } from '../../db/schema';
import { normalizePhoneVN } from '../../lib/util';
import type { GuardianRow, ZaloFollowerRow } from '../mappers';
import type { ZaloSyncResult } from '../../../shared/types';
import { ZaloOaClient } from './client';
import { ZaloApiError } from './errors';
import { ensureAccessToken, forceRefreshOrNull } from './tokenStore';

export interface FollowerUpsert {
  userId: string;
  displayName?: string;
  avatar?: string;
  phone?: string;
  guardianId?: number | null;
  syncedAt: string;
}

/** Thêm/cập nhật người quan tâm; trường không truyền giữ nguyên */
export function upsertFollower(db: DbOrTx, f: FollowerUpsert): ZaloFollowerRow {
  const set: Partial<typeof zaloFollowers.$inferInsert> = { syncedAt: f.syncedAt };
  if (f.displayName !== undefined && f.displayName !== '') set.displayName = f.displayName;
  if (f.avatar !== undefined && f.avatar !== '') set.avatar = f.avatar;
  if (f.phone !== undefined && f.phone !== '') set.phone = f.phone;
  if (f.guardianId !== undefined) set.guardianId = f.guardianId;
  return db
    .insert(zaloFollowers)
    .values({
      userId: f.userId,
      displayName: f.displayName ?? '',
      avatar: f.avatar ?? '',
      phone: f.phone ?? '',
      guardianId: f.guardianId ?? null,
      syncedAt: f.syncedAt,
    })
    .onConflictDoUpdate({ target: zaloFollowers.userId, set })
    .returning()
    .get();
}

export function getFollower(db: DbOrTx, userId: string): ZaloFollowerRow | undefined {
  return db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, userId)).get();
}

/** Tìm phụ huynh theo SĐT (phone hoặc zaloPhone), ưu tiên học sinh đang học, phụ huynh chính */
export function findGuardianByPhone(db: DbOrTx, rawPhone: string): GuardianRow | undefined {
  const phone = normalizePhoneVN(rawPhone);
  if (!phone) return undefined;
  const rows = db
    .select({ g: guardians, status: students.status })
    .from(guardians)
    .innerJoin(students, eq(students.id, guardians.studentId))
    .where(or(eq(guardians.phone, phone), eq(guardians.zaloPhone, phone)))
    .orderBy(desc(guardians.isPrimary), asc(guardians.id))
    .all();
  return (rows.find((r) => r.status === 'active') ?? rows[0])?.g;
}

/** Học sinh theo mã (mọi lớp) – ưu tiên lớp hiện tại và học sinh đang học */
export function findStudentByCodeAnyClass(db: DbOrTx, code: string): typeof students.$inferSelect | undefined {
  const rows = db.select().from(students).where(eq(students.code, code)).all();
  if (rows.length <= 1) return rows[0];
  const active = rows.filter((r) => r.status === 'active');
  return active[active.length - 1] ?? rows[rows.length - 1];
}

/**
 * Ghép người quan tâm với phụ huynh (guardianId = null → bỏ ghép).
 * Giữ ánh xạ 1-1: bỏ các follower khác đang trỏ tới phụ huynh này; bỏ zaloUserId của phụ huynh khác đang giữ user_id này.
 */
export function linkFollowerToGuardian(db: DbOrTx, userId: string, guardianId: number | null, now: string): ZaloFollowerRow {
  const row = upsertFollower(db, { userId, syncedAt: now, guardianId });
  // phụ huynh từng giữ user_id này (nhưng không phải phụ huynh mới) → bỏ
  const clearWhere = guardianId === null ? eq(guardians.zaloUserId, userId) : and(eq(guardians.zaloUserId, userId), ne(guardians.id, guardianId));
  db.update(guardians).set({ zaloUserId: null }).where(clearWhere).run();
  if (guardianId !== null) {
    db.update(zaloFollowers)
      .set({ guardianId: null })
      .where(and(eq(zaloFollowers.guardianId, guardianId), ne(zaloFollowers.userId, userId)))
      .run();
    db.update(guardians).set({ zaloUserId: userId }).where(eq(guardians.id, guardianId)).run();
  }
  return row;
}

/** Tự ghép theo SĐT; trả guardianId nếu ghép được */
export function autoMatchByPhone(db: DbOrTx, userId: string, phone: string, now: string): number | null {
  const g = findGuardianByPhone(db, phone);
  if (!g) return null;
  linkFollowerToGuardian(db, userId, g.id, now);
  return g.id;
}

/** Xoá người quan tâm và bỏ zaloUserId của phụ huynh tương ứng */
export function removeFollower(db: DbOrTx, userId: string): void {
  db.update(guardians).set({ zaloUserId: null }).where(eq(guardians.zaloUserId, userId)).run();
  db.delete(zaloFollowers).where(eq(zaloFollowers.userId, userId)).run();
}

export function listFollowerRows(db: DbOrTx): ZaloFollowerRow[] {
  return db.select().from(zaloFollowers).orderBy(asc(zaloFollowers.displayName), asc(zaloFollowers.userId)).all();
}

export function oaClientFor(ctx: AppContext): ZaloOaClient {
  return new ZaloOaClient({
    fetch: ctx.fetch,
    getToken: () => ensureAccessToken(ctx),
    onTokenRefresh: () => forceRefreshOrNull(ctx),
  });
}

const PAGE_SIZE = 50;
const MAX_PAGES = 10;
export const DEFAULT_SYNC_DETAILS = 50;
export const MAX_SYNC_DETAILS = 500;

/**
 * Đồng bộ người quan tâm từ OA: phân trang getlist (≤ 10 trang × 50), rồi lấy chi tiết tuần tự
 * (tối đa `max` người/lần, ưu tiên người chưa có tên hoặc lâu chưa đồng bộ) và tự ghép theo SĐT đã chia sẻ.
 * Gặp giới hạn tốc độ (-32) → dừng, giữ kết quả đã có.
 */
export async function syncFollowers(ctx: AppContext, opts: { max?: number } = {}): Promise<ZaloSyncResult> {
  const client = oaClientFor(ctx);
  const max = Math.min(MAX_SYNC_DETAILS, Math.max(0, opts.max ?? DEFAULT_SYNC_DETAILS));
  const now = ctx.now().toISOString();

  const ids: string[] = [];
  let total = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const offset = page * PAGE_SIZE;
    let res;
    try {
      res = await client.listFollowers(offset, PAGE_SIZE);
    } catch (e) {
      if (e instanceof ZaloApiError && e.isRateLimit && page > 0) break;
      throw e;
    }
    total = Math.max(total, res.total);
    ids.push(...res.users);
    if (res.users.length < PAGE_SIZE || ids.length >= res.total) break;
  }
  const unique = [...new Set(ids)];
  const existing = new Map(listFollowerRows(ctx.db).map((r) => [r.userId, r]));
  for (const userId of unique) if (!existing.has(userId)) upsertFollower(ctx.db, { userId, syncedAt: now });

  // ưu tiên: chưa có tên → đồng bộ lâu nhất
  const order = [...unique].sort((a, b) => {
    const ra = existing.get(a);
    const rb = existing.get(b);
    const na = ra?.displayName ? 1 : 0;
    const nb = rb?.displayName ? 1 : 0;
    if (na !== nb) return na - nb;
    return (ra?.syncedAt ?? '').localeCompare(rb?.syncedAt ?? '');
  });
  for (const userId of order.slice(0, max)) {
    let d;
    try {
      d = await client.userDetail(userId);
    } catch (e) {
      if (e instanceof ZaloApiError && e.isRateLimit) break;
      if (e instanceof ZaloApiError) continue; // user lỗi riêng lẻ (vd -213) → bỏ qua
      throw e;
    }
    const row = upsertFollower(ctx.db, {
      userId,
      displayName: d.displayName || d.sharedName,
      avatar: d.avatar,
      phone: d.phone,
      syncedAt: ctx.now().toISOString(),
    });
    if (d.phone && row.guardianId === null) autoMatchByPhone(ctx.db, userId, d.phone, ctx.now().toISOString());
  }

  const rows = listFollowerRows(ctx.db);
  return { total: Math.max(total, rows.length), matched: rows.filter((r) => r.guardianId !== null).length };
}
