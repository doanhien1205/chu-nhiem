/**
 * Route sổ đầu bài: tiết học theo khoảng ngày (mặc định tuần hiện tại), ghi/xoá hàng loạt, tổng hợp xếp loại.
 * Xem docs/DESIGN.md mục 9.4.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { dateStr, lessonLogBulkSchema } from '../../shared/schemas';
import { weekRange } from '../../shared/dates';
import { badRequest, zodHook } from '../lib/errors';
import { todayVN } from '../lib/util';
import { idParam } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { deleteLessonLog, lessonSummary, listLessonLogs, requireLessonLogRow, upsertLessonLogs } from '../services/lessons';

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

export function lessonRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** [from, to]: thiếu cả hai → tuần hiện tại (giờ VN, weekStartsOn theo cài đặt thi đua); thiếu một → tuần chứa mốc còn lại */
  function rangeQuery(c: Context): { from: string; to: string } {
    const from = dateQuery(c, 'from');
    const to = dateQuery(c, 'to');
    const week = weekRange(from ?? to ?? todayVN(ctx.now()), ctx.settings.thiDua().weekStartsOn);
    const range = { from: from ?? week.from, to: to ?? week.to };
    if (range.from > range.to) throw badRequest('Tham số from phải không lớn hơn to', range);
    return range;
  }

  r.get('/classes/:classId/lesson-logs/summary', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { from, to } = rangeQuery(c);
    return c.json(lessonSummary(ctx.db, cls.id, from, to));
  });

  r.get('/classes/:classId/lesson-logs', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { from, to } = rangeQuery(c);
    return c.json(listLessonLogs(ctx.db, cls.id, from, to));
  });

  /** { entries: [...] } → upsert theo (date, period), `remove` → xoá; trả các tiết trong khoảng ngày của các mục */
  r.put('/classes/:classId/lesson-logs', zValidator('json', lessonLogBulkSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { entries } = c.req.valid('json');
    return c.json(ctx.db.transaction((tx) => upsertLessonLogs(tx, cls.id, entries)));
  });

  r.delete('/lesson-logs/:id', (c) => {
    const existing = requireLessonLogRow(ctx.db, idParam(c, 'id', 'Tiết học'));
    deleteLessonLog(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
