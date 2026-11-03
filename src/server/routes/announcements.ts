/**
 * Route thông báo của lớp: CRUD + gửi Zalo cho mọi phụ huynh (mẫu `thong_bao_chung`).
 * Xem docs/DESIGN.md mục 9.4.
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { announcementInputSchema } from '../../shared/schemas';
import { zodHook } from '../lib/errors';
import { idParam, partialInput, queryFlag } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import {
  deleteAnnouncement,
  insertAnnouncement,
  listAnnouncements,
  requireAnnouncementRow,
  sendAnnouncement,
  toAnnouncement,
  updateAnnouncement,
} from '../services/announcements';

const announcementUpdateSchema = partialInput(announcementInputSchema);

export function announcementRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  /** `includeExpired` mặc định false (ẩn thông báo có expiresAt < bây giờ); ghim trước, mới trước */
  r.get('/classes/:classId/announcements', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listAnnouncements(ctx.db, cls.id, { includeExpired: queryFlag(c, 'includeExpired'), now: ctx.now().toISOString() }));
  });

  r.post('/classes/:classId/announcements', zValidator('json', announcementInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const row = insertAnnouncement(ctx.db, cls.id, c.req.valid('json'), ctx.now().toISOString());
    return c.json(toAnnouncement(row), 201);
  });

  r.put('/announcements/:id', zValidator('json', announcementUpdateSchema, zodHook), (c) => {
    const existing = requireAnnouncementRow(ctx.db, idParam(c, 'id', 'Thông báo'));
    return c.json(toAnnouncement(updateAnnouncement(ctx.db, existing, c.req.valid('json'))));
  });

  r.delete('/announcements/:id', (c) => {
    const existing = requireAnnouncementRow(ctx.db, idParam(c, 'id', 'Thông báo'));
    deleteAnnouncement(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  /** Gửi tới phụ huynh của mọi học sinh đang học → { results, sentCount, announcement } và tăng sentCount */
  r.post('/announcements/:id/send', async (c) => {
    const existing = requireAnnouncementRow(ctx.db, idParam(c, 'id', 'Thông báo'));
    const result = await sendAnnouncement(ctx, existing);
    c.set('activityLogged', true); // service đã ghi activity_log tường minh
    return c.json(result);
  });

  return r;
}
