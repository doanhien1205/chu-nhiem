/**
 * Route sổ chủ nhiệm: nhật ký tuần / sinh hoạt lớp / họp phụ huynh / sự kiện / ghi chú + tổng hợp tuần.
 * Xem docs/DESIGN.md mục 9.4.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { dateStr, journalEntryInputSchema, journalKindSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { deleteJournal, insertJournal, journalWeekSummary, listJournal, requireJournalRow, toJournalEntry, updateJournal } from '../services/journal';

const journalUpdateSchema = partialInput(journalEntryInputSchema);

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

export function journalRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** Mặc định tuần hiện tại (giờ VN, weekStartsOn theo cài đặt thi đua); `weekStart` bất kì được chuẩn hoá về đầu tuần */
  r.get('/classes/:classId/journal/week-summary', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const weekStart = dateQuery(c, 'weekStart') ?? todayVN(ctx.now());
    return c.json(journalWeekSummary(ctx.db, cls.id, weekStart, ctx.settings.thiDua().weekStartsOn));
  });

  r.get('/classes/:classId/journal', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const kindRaw = c.req.query('kind') || undefined;
    const kind = kindRaw ? journalKindSchema.safeParse(kindRaw) : undefined;
    if (kind && !kind.success) throw badRequest('Loại nhật ký không hợp lệ', { kind: kindRaw });
    const from = dateQuery(c, 'from');
    const to = dateQuery(c, 'to');
    if (from && to && from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
    return c.json(listJournal(ctx.db, cls.id, { kind: kind?.data, from, to }));
  });

  r.post('/classes/:classId/journal', zValidator('json', journalEntryInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const row = insertJournal(ctx.db, cls.id, c.req.valid('json'), ctx.settings.thiDua().weekStartsOn);
    return c.json(toJournalEntry(row), 201);
  });

  r.put('/journal/:id', zValidator('json', journalUpdateSchema, zodHook), (c) => {
    const existing = requireJournalRow(ctx.db, idParam(c, 'id', 'Nhật ký'));
    const row = updateJournal(ctx.db, existing, c.req.valid('json'), ctx.settings.thiDua().weekStartsOn);
    return c.json(toJournalEntry(row));
  });

  r.delete('/journal/:id', (c) => {
    const existing = requireJournalRow(ctx.db, idParam(c, 'id', 'Nhật ký'));
    deleteJournal(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
