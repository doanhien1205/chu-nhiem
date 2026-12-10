/**
 * Route đơn xin phép nghỉ học: danh sách, GVCN ghi nhận (duyệt luôn), duyệt/từ chối, xoá.
 * Duyệt → tạo chuyên cần `co_phep` (xem services/leave.ts). Xem docs/DESIGN.md mục 9.4.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { dateStr, leaveDecisionSchema, leaveRequestInputSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { idParam } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { createLeaveRequest, decideLeaveRequest, deleteLeaveRequest, listLeaveRequests, requireLeaveRow } from '../services/leave';

const leaveStatusSchema = z.enum(['cho_duyet', 'da_duyet', 'tu_choi']);

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

export function leaveRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** `from`/`to` lọc đơn có khoảng nghỉ giao với [from, to]; mới nhất trước */
  r.get('/classes/:classId/leave-requests', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const statusRaw = c.req.query('status') || undefined;
    const status = statusRaw ? leaveStatusSchema.safeParse(statusRaw) : undefined;
    if (status && !status.success) throw badRequest('Trạng thái không hợp lệ', { status: statusRaw });
    const from = dateQuery(c, 'from');
    const to = dateQuery(c, 'to');
    if (from && to && from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
    return c.json(listLeaveRequests(ctx.db, cls.id, { status: status?.data, from, to }));
  });

  /** GVCN ghi nhận (source gvcn); `approve` (mặc định true) → duyệt luôn + tạo chuyên cần */
  r.post('/classes/:classId/leave-requests', zValidator('json', leaveRequestInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const result = ctx.db.transaction(() => createLeaveRequest(ctx, cls.id, c.req.valid('json')));
    c.set('activityLogged', true);
    return c.json(result, 201);
  });

  r.post('/leave-requests/:id/decide', zValidator('json', leaveDecisionSchema, zodHook), (c) => {
    const existing = requireLeaveRow(ctx.db, idParam(c, 'id', 'Đơn xin phép'));
    const result = ctx.db.transaction(() => decideLeaveRequest(ctx, existing, c.req.valid('json')));
    c.set('activityLogged', true);
    return c.json(result);
  });

  r.delete('/leave-requests/:id', (c) => {
    const existing = requireLeaveRow(ctx.db, idParam(c, 'id', 'Đơn xin phép'));
    const { removedAttendance } = ctx.db.transaction(() => deleteLeaveRequest(ctx, existing));
    c.set('activityLogged', true);
    return c.json({ ok: true, id: existing.id, removedAttendance });
  });

  return r;
}
