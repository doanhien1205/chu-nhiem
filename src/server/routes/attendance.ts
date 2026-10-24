/**
 * Route chuyên cần (nghỉ học). Đếm theo "buổi" = bản ghi; TT22 Điều 12 tính theo kế hoạch 1 buổi/ngày
 * nên trường học 1 buổi chỉ nên ghi 1 session mỗi ngày (xem src/server/services/attendance.ts).
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { attendanceDaySchema, dateStr } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { toInt } from '../lib/util';
import { idParam } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { attendanceSummary, listAttendance, saveAttendanceDay } from '../services/attendance';

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

function idQuery(c: Context, name: string): number | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const n = toInt(v);
  if (n === undefined || n <= 0) throw badRequest(`Tham số ${name} không hợp lệ`, { [name]: v });
  return n;
}

export function attendanceRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** Mặc định cả năm học [hk1Start, hk2End]; chỉ học sinh đang học */
  r.get('/classes/:classId/attendance/summary', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const from = dateQuery(c, 'from') ?? cls.hk1Start;
    const to = dateQuery(c, 'to') ?? cls.hk2End;
    if (from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
    return c.json(attendanceSummary(ctx.db, cls, from, to, ctx.settings.alertThresholds().absenceLimit));
  });

  r.get('/classes/:classId/attendance', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const from = dateQuery(c, 'from');
    const to = dateQuery(c, 'to');
    if (from && to && from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
    return c.json(listAttendance(ctx.db, cls.id, { from, to, studentId: idQuery(c, 'studentId') }));
  });

  /** { date, entries: [{ studentId, session, kind | null, reason? }] } → upsert / xoá (kind null); trả bản ghi của ngày */
  r.put('/classes/:classId/attendance', zValidator('json', attendanceDaySchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const { date, entries } = c.req.valid('json');
    const records = ctx.db.transaction((tx) => saveAttendanceDay(tx, cls.id, date, entries));
    return c.json(records);
  });

  return r;
}
