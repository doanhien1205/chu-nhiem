import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { messagePreviewSchema, messageSendSchema, messageTemplateInputSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { toInt } from '../lib/util';
import { idParam } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import {
  listClassMessages,
  listTemplates,
  markMessageSent,
  previewMessage,
  resetDefaultTemplates,
  retryMessage,
  sendMessages,
  upsertTemplates,
} from '../services/messaging';

const messageStatusSchema = z.enum(['pending', 'sent', 'failed', 'manual_pending']);
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const templatesBodySchema = z.object({ templates: z.array(messageTemplateInputSchema).max(200) });

export function messageRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Lịch sử ----------

  r.get('/classes/:classId/messages', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const statusRaw = c.req.query('status') || undefined;
    const status = statusRaw ? messageStatusSchema.safeParse(statusRaw) : undefined;
    if (status && !status.success) throw badRequest('Trạng thái không hợp lệ', { status: statusRaw });
    const from = c.req.query('from') || undefined;
    const to = c.req.query('to') || undefined;
    if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) throw badRequest('Ngày phải có dạng YYYY-MM-DD', { from, to });
    const studentIdRaw = c.req.query('studentId');
    const studentId = toInt(studentIdRaw || undefined);
    if (studentIdRaw && studentId === undefined) throw badRequest('studentId không hợp lệ', { studentId: studentIdRaw });
    return c.json(listClassMessages(ctx.db, cls.id, { status: status?.data, studentId, from, to, limit: toInt(c.req.query('limit'), 200) }));
  });

  // ---------- Soạn / gửi ----------

  r.post('/messages/preview', zValidator('json', messagePreviewSchema, zodHook), (c) => c.json(previewMessage(ctx, c.req.valid('json'))));

  r.post('/messages/send', zValidator('json', messageSendSchema, zodHook), async (c) => c.json(await sendMessages(ctx, c.req.valid('json'))));

  r.post('/messages/:id/mark-sent', (c) => c.json(markMessageSent(ctx, idParam(c, 'id', 'Tin nhắn'))));

  r.post('/messages/:id/retry', async (c) => c.json(await retryMessage(ctx, idParam(c, 'id', 'Tin nhắn'))));

  // ---------- Mẫu tin ----------

  r.get('/message-templates', (c) => c.json(listTemplates(ctx.db)));

  r.put('/message-templates', zValidator('json', templatesBodySchema, zodHook), (c) => {
    const { templates } = c.req.valid('json');
    const keys = templates.map((t) => t.key);
    const dup = keys.find((k, i) => keys.indexOf(k) !== i);
    if (dup) throw badRequest(`Khoá mẫu "${dup}" bị trùng`, { key: dup });
    return c.json(ctx.db.transaction((tx) => upsertTemplates(tx, templates)));
  });

  r.post('/message-templates/reset-defaults', (c) => c.json(ctx.db.transaction((tx) => resetDefaultTemplates(tx))));

  return r;
}
