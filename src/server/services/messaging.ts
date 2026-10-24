/**
 * Soạn, xem trước, gửi và lưu lịch sử tin nhắn cho phụ huynh; quản lý mẫu tin.
 * Mọi lần gửi đều ghi bảng `messages` (pending → sent | failed | manual_pending).
 */
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, notInArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { guardians, messageTemplates, messages, students, violationTypes, violations } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { todayVN } from '../lib/util';
import { DEFAULT_MESSAGE_TEMPLATES } from '../../shared/constants';
import { currentSemester } from '../../shared/dates';
import { COMMENT_LABEL, LEVEL4_LABEL, MEASURE_LABEL, formatScore } from '../../shared/labels';
import type { messagePreviewSchema, messageSendSchema, messageTemplateInputSchema } from '../../shared/schemas';
import type { Channel, Guardian, Message, MessagePreview, MessageStatus, MessageTemplate, SendResult, Semester } from '../../shared/types';
import { requireClassRow } from './classes';
import { toClassInfo, toGuardian, toMessage, toMessageTemplate, type GuardianRow, type MessageRow } from './mappers';
import { loadClassResults } from './results';
import { listGuardianRows, requireStudentRow } from './students';
import { buildTemplateContext, renderTemplate } from './templates';
import { getProvider } from './zalo/providers';
import type { OutgoingMessage, ProviderResult, ZaloProvider } from './zalo/types';

export type MessagePreviewInput = z.infer<typeof messagePreviewSchema>;
export type MessageSendInput = z.infer<typeof messageSendSchema>;
export type MessageTemplateInput = z.infer<typeof messageTemplateInputSchema>;

// ---------- Context mẫu tin ----------

/** Các khoá tự điền từ dữ liệu học sinh khi params chưa có */
const AUTO_KEYS = ['so_buoi_nghi', 'ket_qua_hoc_tap', 'ket_qua_ren_luyen', 'bang_diem'] as const;

export interface MessageContextOptions {
  /** phụ huynh nhận tin (undefined = phụ huynh chính/đầu tiên; null = không xưng tên) */
  guardian?: Pick<Guardian, 'name' | 'relation'> | null;
  semester?: Semester;
  /** ngày liên quan (YYYY-MM-DD); mặc định hôm nay */
  date?: string;
  params: Record<string, string>;
}

/** Context đầy đủ cho một học sinh: lớp, phụ huynh, ngày, học kì + số buổi nghỉ, kết quả, bảng điểm (tự điền khi params chưa có) */
export function buildStudentMessageContext(ctx: AppContext, studentId: number, opts: MessageContextOptions): Record<string, string> {
  const st = requireStudentRow(ctx.db, studentId);
  const classInfo = toClassInfo(requireClassRow(ctx.db, st.classId));
  const guardian = opts.guardian === undefined ? (listGuardianRows(ctx.db, studentId)[0] ?? null) : opts.guardian;
  const date = opts.date ?? todayVN(ctx.now());
  const semester = opts.semester ?? currentSemester(classInfo, date);

  const auto: Record<string, string> = {};
  if (AUTO_KEYS.some((k) => opts.params[k] === undefined)) {
    const res = loadClassResults(ctx.db, st.classId, { includeInactive: true, studentIds: [studentId] });
    const r = res.byStudent.get(studentId);
    if (r) {
      auto.so_buoi_nghi = String(r.absences.total);
      const period = semester === 1 ? 'hk1' : 'hk2';
      const level = r.academics.academic[period].level;
      auto.ket_qua_hoc_tap = level ? LEVEL4_LABEL[level] : '';
      const conduct = semester === 1 ? r.conduct.hk1 : r.conduct.hk2;
      auto.ket_qua_ren_luyen = conduct ? LEVEL4_LABEL[conduct] : '';
      const shortNames = new Map(res.activeSubjects.map((s) => [s.id, s.shortName || s.name]));
      const lines: string[] = [];
      for (const sr of r.academics.semesters[semester === 1 ? '1' : '2']) {
        const value = sr.kind === 'score' ? formatScore(sr.average) : sr.level ? COMMENT_LABEL[sr.level] : '';
        if (value) lines.push(`${shortNames.get(sr.subjectId) ?? sr.name}: ${value}`);
      }
      auto.bang_diem = lines.join('\n');
    }
  }
  return buildTemplateContext({ classInfo, student: st, guardian, date, semester, extra: { ...auto, ...opts.params } });
}

// ---------- Mẫu tin ----------

const DEFAULT_KEYS = new Set(DEFAULT_MESSAGE_TEMPLATES.map((t) => t.key));

/** Bảng mẫu trống → chèn bộ mẫu mặc định (isSystem) */
export function ensureDefaultTemplates(db: DbOrTx): void {
  const n = db.select({ n: count() }).from(messageTemplates).get()?.n ?? 0;
  if (n > 0) return;
  for (const t of DEFAULT_MESSAGE_TEMPLATES) {
    db.insert(messageTemplates).values({ key: t.key, name: t.name, body: t.body, isSystem: true }).onConflictDoNothing().run();
  }
}

export function listTemplates(db: DbOrTx): MessageTemplate[] {
  ensureDefaultTemplates(db);
  return db.select().from(messageTemplates).orderBy(asc(messageTemplates.id)).all().map(toMessageTemplate);
}

/** Upsert theo key; mẫu hệ thống thiếu trong danh sách vẫn giữ; mẫu tự tạo không có trong danh sách → xoá */
export function upsertTemplates(db: DbOrTx, inputs: MessageTemplateInput[]): MessageTemplate[] {
  ensureDefaultTemplates(db);
  const keys = inputs.map((t) => t.key);
  for (const t of inputs) {
    const values = { name: t.name, body: t.body, znsTemplateId: t.znsTemplateId, znsParamMap: JSON.stringify(t.znsParamMap) };
    db.insert(messageTemplates)
      .values({ key: t.key, ...values, isSystem: DEFAULT_KEYS.has(t.key) })
      .onConflictDoUpdate({ target: messageTemplates.key, set: values })
      .run();
  }
  const del = keys.length ? and(eq(messageTemplates.isSystem, false), notInArray(messageTemplates.key, keys)) : eq(messageTemplates.isSystem, false);
  db.delete(messageTemplates).where(del).run();
  return listTemplates(db);
}

/** Ghi đè tên + nội dung các mẫu hệ thống về mặc định (giữ cấu hình ZNS) */
export function resetDefaultTemplates(db: DbOrTx): MessageTemplate[] {
  for (const t of DEFAULT_MESSAGE_TEMPLATES) {
    db.insert(messageTemplates)
      .values({ key: t.key, name: t.name, body: t.body, isSystem: true })
      .onConflictDoUpdate({ target: messageTemplates.key, set: { name: t.name, body: t.body, isSystem: true } })
      .run();
  }
  return listTemplates(db);
}

export interface ResolvedTemplate {
  body: string;
  templateKey: string | null;
}

/** Nội dung mẫu: body tự soạn (nếu có) > mẫu trong DB > mẫu mặc định */
export function resolveTemplate(db: DbOrTx, templateKey: string | undefined, body: string | undefined): ResolvedTemplate {
  const custom = body?.trim() ?? '';
  if (templateKey) {
    const row = db.select().from(messageTemplates).where(eq(messageTemplates.key, templateKey)).get();
    const def = DEFAULT_MESSAGE_TEMPLATES.find((t) => t.key === templateKey);
    if (!row && !def) throw badRequest(`Mẫu tin "${templateKey}" không tồn tại`, { templateKey });
    return { body: custom || row?.body || def?.body || '', templateKey };
  }
  if (!custom) throw badRequest('Cần chọn mẫu tin hoặc nhập nội dung tin nhắn');
  return { body: custom, templateKey: null };
}

// ---------- Xem trước ----------

export function previewMessage(ctx: AppContext, input: MessagePreviewInput): MessagePreview {
  const st = requireStudentRow(ctx.db, input.studentId);
  const tpl = resolveTemplate(ctx.db, input.templateKey, input.body);
  const gs = listGuardianRows(ctx.db, st.id);
  const primary = gs.find((g) => g.isPrimary) ?? gs[0] ?? null;
  const context = buildStudentMessageContext(ctx, st.id, { guardian: primary, params: input.params });
  return {
    body: renderTemplate(tpl.body, context),
    recipients: gs.map((g) => ({
      guardianId: g.id,
      name: g.name,
      relation: g.relation,
      phone: g.phone,
      zaloPhone: g.zaloPhone,
      zaloUserId: g.zaloUserId,
      notify: g.notify,
      isPrimary: g.isPrimary,
    })),
  };
}

// ---------- Gửi ----------

/** tracking_id ≤ 48 ký tự, không ký tự đặc biệt */
export function makeTrackingId(messageId: number, now: Date): string {
  return `cn-${messageId}-${now.getTime()}`.slice(0, 48);
}

function toSendResult(row: MessageRow): SendResult {
  return {
    messageId: row.id,
    studentId: row.studentId,
    recipientName: row.recipientName,
    status: row.status,
    channel: row.channel,
    deepLink: row.deepLink,
    error: row.error,
  };
}

/** Đánh dấu vi phạm đã thông báo phụ huynh (lần đầu) */
function markRelatedNotified(db: DbOrTx, relatedType: string | null, relatedId: number | null, now: string): void {
  if (relatedType !== 'violation' || !relatedId) return;
  db.update(violations)
    .set({ parentNotifiedAt: now, updatedAt: now })
    .where(and(eq(violations.id, relatedId), isNull(violations.parentNotifiedAt)))
    .run();
}

function applyProviderResult(db: DbOrTx, id: number, channel: Channel, r: ProviderResult, now: string): MessageRow {
  const row = db
    .update(messages)
    .set({
      channel,
      status: r.status,
      providerMessageId: r.providerMessageId ?? null,
      error: r.error ?? null,
      deepLink: r.deepLink ?? null,
      sentAt: r.status === 'sent' ? now : null,
    })
    .where(eq(messages.id, id))
    .returning()
    .get();
  if (!row) throw notFound('Tin nhắn');
  if (row.status === 'sent') markRelatedNotified(db, row.relatedType, row.relatedId, now);
  return row;
}

async function safeSend(provider: ZaloProvider, input: OutgoingMessage): Promise<ProviderResult> {
  try {
    return await provider.send(input);
  } catch (e) {
    return { status: 'failed', error: e instanceof Error ? e.message : String(e) };
  }
}

/** Thông tin bổ sung từ bản ghi liên quan (vi phạm: ngày, nội dung, biện pháp) */
function relatedDefaults(db: DbOrTx, relatedType: string | undefined, relatedId: number | undefined): { date?: string; params: Record<string, string> } {
  if (relatedType !== 'violation' || !relatedId) return { params: {} };
  const v = db.select().from(violations).where(eq(violations.id, relatedId)).get();
  if (!v) return { params: {} };
  const typeName = v.typeId ? db.select({ name: violationTypes.name }).from(violationTypes).where(eq(violationTypes.id, v.typeId)).get()?.name : undefined;
  return {
    date: v.date,
    params: {
      noi_dung: v.title || typeName || v.description || 'vi phạm nội quy',
      bien_phap: v.measure ? MEASURE_LABEL[v.measure] : '',
    },
  };
}

export async function sendMessages(ctx: AppContext, input: MessageSendInput): Promise<{ results: SendResult[] }> {
  const tpl = resolveTemplate(ctx.db, input.templateKey, input.body);
  const studentIds = [...new Set(input.studentIds)];
  const rows = ctx.db.select().from(students).where(inArray(students.id, studentIds)).all();
  const missing = studentIds.filter((id) => !rows.some((r) => r.id === id));
  if (missing.length) throw notFound(`Học sinh (id ${missing.join(', ')})`);

  const provider = getProvider(ctx, input.channel);
  const related = relatedDefaults(ctx.db, input.relatedType, input.relatedId);
  const params = { ...related.params, ...input.params };
  const results: SendResult[] = [];

  for (const studentId of studentIds) {
    const gs = listGuardianRows(ctx.db, studentId);
    const recipients: GuardianRow[] = input.allGuardians ? gs.filter((g) => g.notify) : [gs.find((g) => g.isPrimary) ?? gs[0]].filter((g): g is GuardianRow => Boolean(g));
    if (recipients.length === 0) {
      const now = ctx.now().toISOString();
      const row = ctx.db
        .insert(messages)
        .values({
          studentId,
          guardianId: null,
          recipientName: '',
          recipientPhone: '',
          recipientZaloUserId: null,
          channel: provider.channel,
          templateKey: tpl.templateKey,
          body: renderTemplate(tpl.body, buildStudentMessageContext(ctx, studentId, { guardian: null, date: related.date, params })),
          status: 'failed',
          error: gs.length === 0 ? 'Học sinh chưa có phụ huynh' : 'Không có phụ huynh nào bật nhận thông báo',
          relatedType: input.relatedType ?? null,
          relatedId: input.relatedId ?? null,
          createdAt: now,
        })
        .returning()
        .get();
      results.push(toSendResult(row));
      continue;
    }
    for (const g of recipients) {
      const context = buildStudentMessageContext(ctx, studentId, { guardian: toGuardian(g), date: related.date, params });
      const body = renderTemplate(tpl.body, context);
      const now = ctx.now();
      const pending = ctx.db
        .insert(messages)
        .values({
          studentId,
          guardianId: g.id,
          recipientName: g.name,
          recipientPhone: g.zaloPhone || g.phone,
          recipientZaloUserId: g.zaloUserId,
          channel: provider.channel,
          templateKey: tpl.templateKey,
          body,
          status: 'pending',
          relatedType: input.relatedType ?? null,
          relatedId: input.relatedId ?? null,
          createdAt: now.toISOString(),
        })
        .returning()
        .get();
      const r = await safeSend(provider, {
        to: { name: g.name, phone: g.zaloPhone || g.phone, zaloUserId: g.zaloUserId },
        body,
        templateKey: tpl.templateKey,
        params: context,
        trackingId: makeTrackingId(pending.id, now),
      });
      results.push(toSendResult(applyProviderResult(ctx.db, pending.id, provider.channel, r, ctx.now().toISOString())));
    }
  }
  return { results };
}

// ---------- Lịch sử / thao tác trên một tin ----------

export function requireMessageRow(db: DbOrTx, id: number): MessageRow {
  const row = db.select().from(messages).where(eq(messages.id, id)).get();
  if (!row) throw notFound('Tin nhắn');
  return row;
}

export interface ListMessagesOptions {
  status?: MessageStatus;
  studentId?: number;
  /** lọc theo ngày tạo (YYYY-MM-DD) */
  from?: string;
  to?: string;
  limit?: number;
}

export function listClassMessages(db: DbOrTx, classId: number, opts: ListMessagesOptions = {}): Message[] {
  const conds = [eq(students.classId, classId)];
  if (opts.status) conds.push(eq(messages.status, opts.status));
  if (opts.studentId) conds.push(eq(messages.studentId, opts.studentId));
  if (opts.from) conds.push(gte(messages.createdAt, opts.from));
  if (opts.to) conds.push(lte(messages.createdAt, `${opts.to}T23:59:59.999Z`));
  const limit = Math.min(1000, Math.max(1, opts.limit ?? 200));
  return db
    .select({ m: messages })
    .from(messages)
    .innerJoin(students, eq(students.id, messages.studentId))
    .where(and(...conds))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(limit)
    .all()
    .map(({ m }) => toMessage(m));
}

/** GVCN xác nhận đã gửi thủ công (chỉ manual_pending/failed) */
export function markMessageSent(ctx: AppContext, id: number): Message {
  const row = requireMessageRow(ctx.db, id);
  if (row.status !== 'manual_pending' && row.status !== 'failed') {
    throw badRequest(`Tin nhắn đang ở trạng thái "${row.status}", chỉ đánh dấu được tin chờ gửi thủ công hoặc tin lỗi`, { status: row.status });
  }
  const now = ctx.now().toISOString();
  const updated = ctx.db.update(messages).set({ status: 'sent', sentAt: now, error: null }).where(eq(messages.id, id)).returning().get();
  if (!updated) throw notFound('Tin nhắn');
  markRelatedNotified(ctx.db, updated.relatedType, updated.relatedId, now);
  return toMessage(updated);
}

/** Gửi lại tin lỗi/chờ gửi qua kênh hiện tại (giữ nguyên nội dung) */
export async function retryMessage(ctx: AppContext, id: number, channel?: Channel): Promise<Message> {
  const row = requireMessageRow(ctx.db, id);
  if (row.status !== 'failed' && row.status !== 'manual_pending') {
    throw badRequest(`Tin nhắn đang ở trạng thái "${row.status}", chỉ gửi lại được tin lỗi hoặc tin chờ gửi thủ công`, { status: row.status });
  }
  const provider = getProvider(ctx, channel);
  const g = row.guardianId ? ctx.db.select().from(guardians).where(eq(guardians.id, row.guardianId)).get() : undefined;
  if (!g && !row.recipientPhone && !row.recipientZaloUserId) throw badRequest('Tin nhắn không có người nhận (học sinh chưa có phụ huynh)');
  const to = g
    ? { name: g.name, phone: g.zaloPhone || g.phone, zaloUserId: g.zaloUserId }
    : { name: row.recipientName, phone: row.recipientPhone, zaloUserId: row.recipientZaloUserId };
  const params = row.studentId ? buildStudentMessageContext(ctx, row.studentId, { guardian: g ? toGuardian(g) : null, params: {} }) : {};
  const now = ctx.now();
  ctx.db
    .update(messages)
    .set({ status: 'pending', recipientName: to.name, recipientPhone: to.phone, recipientZaloUserId: to.zaloUserId, guardianId: g?.id ?? row.guardianId })
    .where(eq(messages.id, id))
    .run();
  const r = await safeSend(provider, { to, body: row.body, templateKey: row.templateKey, params, trackingId: makeTrackingId(id, now) });
  return toMessage(applyProviderResult(ctx.db, id, provider.channel, r, ctx.now().toISOString()));
}

/** Gửi thử (Cài đặt > Zalo): ghi log với studentId null */
export async function sendTestMessage(
  ctx: AppContext,
  input: { phone?: string; userId?: string; body: string; channel?: Channel; templateKey?: string; params?: Record<string, string> },
): Promise<MessageRow> {
  const provider = getProvider(ctx, input.channel);
  const now = ctx.now();
  const phone = input.phone ?? '';
  const pending = ctx.db
    .insert(messages)
    .values({
      studentId: null,
      guardianId: null,
      recipientName: 'Gửi thử',
      recipientPhone: phone,
      recipientZaloUserId: input.userId ?? null,
      channel: provider.channel,
      templateKey: input.templateKey ?? null,
      body: input.body,
      status: 'pending',
      relatedType: 'test',
      createdAt: now.toISOString(),
    })
    .returning()
    .get();
  const r = await safeSend(provider, {
    to: { name: 'Gửi thử', phone, zaloUserId: input.userId ?? null },
    body: input.body,
    templateKey: input.templateKey ?? null,
    params: input.params ?? {},
    trackingId: makeTrackingId(pending.id, now),
  });
  return applyProviderResult(ctx.db, pending.id, provider.channel, r, ctx.now().toISOString());
}
