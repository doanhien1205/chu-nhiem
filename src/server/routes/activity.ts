/**
 * Route: nhật ký hoạt động (dấu vết số), dòng thời gian học sinh, nhật ký liên lạc với phụ huynh.
 * Xem docs/DESIGN.md mục 9.3.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { contactChannelSchema, contactLogInputSchema, dateStr } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { toInt } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { requireClassRow } from '../services/classes';
import { requireStudentRow } from '../services/students';
import { ACTIVITY_DEFAULT_LIMIT, ACTIVITY_MAX_LIMIT, listActivity } from '../services/activity';
import { isTimelineKind, studentTimeline } from '../services/timeline';
import { createContactLog, deleteContactLog, listContactLogs, requireContactLogRow, updateContactLog } from '../services/contactLogs';
import type { ActivityActor, TimelineKind } from '../../shared/types';

const actorSchema = z.enum(['gvcn', 'phu_huynh', 'thiet_bi', 'he_thong']);
const contactLogUpdateSchema = partialInput(contactLogInputSchema);

/** Tham số ngày YYYY-MM-DD tuỳ chọn; sai định dạng → 400 */
function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

/** Tham số số nguyên dương tuỳ chọn; sai → 400 */
function idQuery(c: Context, name: string): number | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const n = toInt(v);
  if (n === undefined || n <= 0) throw badRequest(`Tham số ${name} không hợp lệ`, { [name]: v });
  return n;
}

function enumQuery<T extends z.ZodType>(c: Context, name: string, schema: T): z.infer<T> | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = schema.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} không hợp lệ`, { [name]: v });
  return r.data as z.infer<T>;
}

/** from/to: from > to → 400 */
function dateRange(c: Context): { from?: string; to?: string } {
  const from = dateQuery(c, 'from');
  const to = dateQuery(c, 'to');
  if (from && to && from > to) throw badRequest('Tham số from phải không lớn hơn to', { from, to });
  return { from, to };
}

/** ?kinds=violation,contact → TimelineKind[]; loại lạ → 400 */
function kindsQuery(c: Context): TimelineKind[] | undefined {
  const raw = c.req.query('kinds');
  if (!raw) return undefined;
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const bad = parts.filter((p) => !isTimelineKind(p));
  if (bad.length) throw badRequest('Tham số kinds có loại không hợp lệ', { kinds: bad });
  return parts.filter(isTimelineKind);
}

export function activityRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Nhật ký hoạt động ----------

  r.get('/classes/:classId/activity', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const limitRaw = c.req.query('limit');
    const limit = limitRaw ? toInt(limitRaw) : undefined;
    if (limitRaw && (limit === undefined || limit <= 0)) throw badRequest('Tham số limit không hợp lệ', { limit: limitRaw });
    return c.json(
      listActivity(ctx.db, cls.id, {
        ...dateRange(c),
        studentId: idQuery(c, 'studentId'),
        entity: c.req.query('entity')?.trim() || undefined,
        actor: enumQuery(c, 'actor', actorSchema) as ActivityActor | undefined,
        limit: Math.min(limit ?? ACTIVITY_DEFAULT_LIMIT, ACTIVITY_MAX_LIMIT),
      }),
    );
  });

  // ---------- Dòng thời gian học sinh ----------

  r.get('/students/:id/timeline', (c) => {
    const student = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    return c.json(studentTimeline(ctx.db, student.id, { ...dateRange(c), kinds: kindsQuery(c) }));
  });

  // ---------- Nhật ký liên lạc ----------

  r.get('/classes/:classId/contact-logs', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(
      listContactLogs(ctx.db, cls.id, {
        ...dateRange(c),
        studentId: idQuery(c, 'studentId'),
        channel: enumQuery(c, 'channel', contactChannelSchema),
      }),
    );
  });

  r.post('/students/:id/contact-logs', zValidator('json', contactLogInputSchema, zodHook), (c) => {
    const student = requireStudentRow(ctx.db, idParam(c, 'id', 'Học sinh'));
    const log = ctx.db.transaction((tx) => createContactLog(tx, student.id, c.req.valid('json')));
    return c.json(log, 201);
  });

  r.put('/contact-logs/:id', zValidator('json', contactLogUpdateSchema, zodHook), (c) => {
    const existing = requireContactLogRow(ctx.db, idParam(c, 'id', 'Nhật ký liên lạc'));
    const log = ctx.db.transaction((tx) => updateContactLog(tx, existing, c.req.valid('json')));
    return c.json(log);
  });

  r.delete('/contact-logs/:id', (c) => {
    const existing = requireContactLogRow(ctx.db, idParam(c, 'id', 'Nhật ký liên lạc'));
    deleteContactLog(ctx.db, existing.id);
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
