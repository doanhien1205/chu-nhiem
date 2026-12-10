import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { alertDismissSchema } from '../../shared/schemas';
import { badRequest, notFound, zodHook } from '../lib/errors';
import { toInt } from '../lib/util';
import { idParam, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { computeClassAlerts, dismissAlert, undismissAlert } from '../services/alerts';

export function alertRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** Cảnh báo của lớp: ?includeDismissed=1 trả cả cảnh báo đã xử lý; ?studentId= lọc theo học sinh */
  r.get('/classes/:classId/alerts', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const studentRaw = c.req.query('studentId') || undefined;
    const studentId = toInt(studentRaw);
    if (studentRaw !== undefined && (studentId === undefined || studentId <= 0)) {
      throw badRequest('studentId không hợp lệ', { studentId: studentRaw });
    }
    return c.json(computeClassAlerts(ctx, cls.id, { includeDismissed: queryFlag(c, 'includeDismissed'), studentId }));
  });

  /** Đánh dấu đã xử lý (upsert theo key) */
  r.post('/alerts/dismiss', zValidator('json', alertDismissSchema, zodHook), (c) => {
    const { key, note } = c.req.valid('json');
    dismissAlert(ctx, key, note ?? '');
    return c.json({ ok: true });
  });

  /** Bỏ đánh dấu đã xử lý; key chứa dấu ':' (vd low_score:12:3:1:tx:1) – Hono đã giải mã %3A */
  r.delete('/alerts/dismiss/:key', (c) => {
    const key = c.req.param('key');
    if (!key || !undismissAlert(ctx, key)) throw notFound('Cảnh báo đã xử lý');
    return c.json({ ok: true });
  });

  return r;
}
