/**
 * Thông báo của lớp (hiển thị ở cổng phụ huynh, có thể gửi Zalo cho mọi phụ huynh qua mẫu `thong_bao_chung`).
 */
import { and, desc, eq, gte, isNull, or } from 'drizzle-orm';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { announcements, students } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { nowIso } from '../lib/util';
import type { Announcement, AnnouncementAudience, SendResult } from '../../shared/types';
import { logActivity } from './activity';
import { sendMessages } from './messaging';

export type AnnouncementRow = typeof announcements.$inferSelect;

export interface AnnouncementInput {
  title: string;
  body: string;
  pinned: boolean;
  audience: AnnouncementAudience;
  /** ISO 8601 (hoặc YYYY-MM-DD); không gửi → bây giờ */
  publishAt?: string;
  expiresAt: string | null;
}

/** Mẫu tin dùng khi gửi thông báo cho phụ huynh */
export const ANNOUNCEMENT_TEMPLATE_KEY = 'thong_bao_chung';

export function toAnnouncement(r: AnnouncementRow): Announcement {
  return {
    id: r.id,
    classId: r.classId,
    title: r.title,
    body: r.body,
    pinned: r.pinned,
    audience: r.audience,
    publishAt: r.publishAt,
    expiresAt: r.expiresAt,
    sentCount: r.sentCount,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Chuẩn hoá thời điểm về ISO 8601 (để so sánh chuỗi trong SQL); không parse được → 400 */
export function normalizeIso(value: string, field: string): string {
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw badRequest(`Trường ${field} phải là thời điểm ISO 8601 hoặc ngày YYYY-MM-DD`, { [field]: value });
  return new Date(t).toISOString();
}

export interface ListAnnouncementsOptions {
  /** mặc định false: ẩn thông báo có expiresAt < now */
  includeExpired?: boolean;
  /** thời điểm "bây giờ" (ISO) để so hạn */
  now: string;
}

/** Thông báo của lớp: ghim trước, rồi mới trước (publishAt giảm dần, id giảm dần) */
export function listAnnouncements(db: DbOrTx, classId: number, opts: ListAnnouncementsOptions): Announcement[] {
  const conds = [eq(announcements.classId, classId)];
  if (!opts.includeExpired) conds.push(or(isNull(announcements.expiresAt), gte(announcements.expiresAt, opts.now))!);
  return db
    .select()
    .from(announcements)
    .where(and(...conds))
    .orderBy(desc(announcements.pinned), desc(announcements.publishAt), desc(announcements.id))
    .all()
    .map(toAnnouncement);
}

export function getAnnouncementRow(db: DbOrTx, id: number): AnnouncementRow | undefined {
  return db.select().from(announcements).where(eq(announcements.id, id)).get();
}

export function requireAnnouncementRow(db: DbOrTx, id: number): AnnouncementRow {
  const row = getAnnouncementRow(db, id);
  if (!row) throw notFound('Thông báo');
  return row;
}

export function insertAnnouncement(db: DbOrTx, classId: number, input: AnnouncementInput, now: string): AnnouncementRow {
  return db
    .insert(announcements)
    .values({
      classId,
      title: input.title,
      body: input.body,
      pinned: input.pinned,
      audience: input.audience,
      publishAt: input.publishAt ? normalizeIso(input.publishAt, 'publishAt') : now,
      expiresAt: input.expiresAt ? normalizeIso(input.expiresAt, 'expiresAt') : null,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

/** Cập nhật từng phần (không đổi sentCount) */
export function updateAnnouncement(db: DbOrTx, existing: AnnouncementRow, patch: Partial<AnnouncementInput>): AnnouncementRow {
  return (
    db
      .update(announcements)
      .set({
        title: patch.title,
        body: patch.body,
        pinned: patch.pinned,
        audience: patch.audience,
        publishAt: patch.publishAt === undefined ? undefined : normalizeIso(patch.publishAt, 'publishAt'),
        expiresAt: patch.expiresAt === undefined ? undefined : patch.expiresAt ? normalizeIso(patch.expiresAt, 'expiresAt') : null,
        updatedAt: nowIso(),
      })
      .where(eq(announcements.id, existing.id))
      .returning()
      .get() ?? existing
  );
}

export function deleteAnnouncement(db: DbOrTx, id: number): void {
  db.delete(announcements).where(eq(announcements.id, id)).run();
}

// ---------- Gửi Zalo ----------

export interface SendAnnouncementResult {
  results: SendResult[];
  /** số tin đã gửi / chờ gửi thủ công trong lần này */
  sentCount: number;
  announcement: Announcement;
}

/**
 * Gửi thông báo tới phụ huynh của mọi học sinh đang học trong lớp (phụ huynh chính của từng em) qua `sendMessages`
 * với mẫu `thong_bao_chung` (`noi_dung` = tiêu đề + nội dung), relatedType 'announcement'.
 * `sentCount` của thông báo tăng theo số kết quả `sent` / `manual_pending`; ghi activity_log.
 * Lớp chưa có học sinh đang học → 400.
 */
export async function sendAnnouncement(ctx: AppContext, row: AnnouncementRow): Promise<SendAnnouncementResult> {
  const studentIds = ctx.db
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.classId, row.classId), eq(students.status, 'active')))
    .all()
    .map((s) => s.id);
  if (studentIds.length === 0) throw badRequest('Lớp chưa có học sinh đang học để gửi thông báo', { classId: row.classId });

  const noiDung = row.body ? `${row.title}\n${row.body}` : row.title;
  const { results } = await sendMessages(ctx, {
    studentIds,
    templateKey: ANNOUNCEMENT_TEMPLATE_KEY,
    params: { noi_dung: noiDung },
    allGuardians: false,
    relatedType: 'announcement',
    relatedId: row.id,
  });
  const sentCount = results.filter((r) => r.status === 'sent' || r.status === 'manual_pending').length;
  const updated =
    ctx.db
      .update(announcements)
      .set({ sentCount: row.sentCount + sentCount, updatedAt: ctx.now().toISOString() })
      .where(eq(announcements.id, row.id))
      .returning()
      .get() ?? row;
  logActivity(ctx, {
    action: 'send',
    entity: 'announcements',
    entityId: row.id,
    classId: row.classId,
    summary: `Gửi thông báo "${row.title}" tới ${sentCount}/${results.length} phụ huynh`,
    details: { sentCount, total: results.length, failed: results.filter((r) => r.status === 'failed').length },
  });
  return { results, sentCount, announcement: toAnnouncement(updated) };
}
