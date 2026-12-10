/**
 * Route: thiết bị trong lớp (camera, cảm biến, đầu đọc thẻ), số liệu cảm biến và check-in thủ công.
 * Xem docs/DESIGN.md mục 9.1. Thiết bị gửi dữ liệu qua `/iot/*` (routes/iot.ts).
 * Cấp lại mã và check-in thủ công ghi activity_log tường minh (đặt `activityLogged`); tạo/sửa/xoá thiết bị do middleware chung ghi.
 */
import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context';
import { checkins, classDevices } from '../db/schema';
import { dateStr, deviceInputSchema, manualCheckinSchema } from '../../shared/schemas';
import { badRequest, zodHook } from '../lib/errors';
import { toInt, todayVN } from '../lib/util';
import { idParam, partialInput } from '../lib/validation';
import { logActivity } from '../services/activity';
import { requireClassRow } from '../services/classes';
import {
  DEFAULT_READINGS_LIMIT,
  deviceWithLatest,
  findRecentCheckin,
  generateDeviceToken,
  insertCheckin,
  listCheckins,
  listDevices,
  listReadings,
  normalizeIsoTime,
  normalizePosition,
  requireCheckinRow,
  requireDeviceRow,
  storedToken,
  timeVN,
} from '../services/devices';
import { requireStudentsInClass } from '../services/violations';

const deviceUpdateSchema = partialInput(deviceInputSchema);

function dateQuery(c: Context, name: string): string | undefined {
  const v = c.req.query(name);
  if (!v) return undefined;
  const r = dateStr.safeParse(v);
  if (!r.success) throw badRequest(`Tham số ${name} phải có dạng YYYY-MM-DD`, { [name]: v });
  return r.data;
}

export function deviceRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  // ---------- Thiết bị ----------

  r.get('/classes/:classId/devices', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listDevices(ctx.db, cls.id));
  });

  /** 201 ClassDeviceWithToken – `token` chỉ trả về lần này */
  r.post('/classes/:classId/devices', zValidator('json', deviceInputSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const body = c.req.valid('json');
    const token = generateDeviceToken();
    const row = ctx.db
      .insert(classDevices)
      .values({
        classId: cls.id,
        kind: body.kind,
        name: body.name,
        streamUrl: body.streamUrl,
        streamType: body.streamType,
        token: storedToken(token),
        position: JSON.stringify(normalizePosition(body.position)),
        isActive: body.isActive,
        note: body.note,
        createdAt: ctx.now().toISOString(),
      })
      .returning()
      .get();
    return c.json({ ...deviceWithLatest(ctx.db, row), token }, 201);
  });

  r.put('/devices/:id', zValidator('json', deviceUpdateSchema, zodHook), (c) => {
    const existing = requireDeviceRow(ctx.db, idParam(c, 'id', 'Thiết bị'));
    const { position, ...body } = c.req.valid('json');
    ctx.db
      .update(classDevices)
      .set({ ...body, position: position === undefined ? undefined : JSON.stringify(normalizePosition(position)) })
      .where(eq(classDevices.id, existing.id))
      .run();
    return c.json(deviceWithLatest(ctx.db, requireDeviceRow(ctx.db, existing.id)));
  });

  r.delete('/devices/:id', (c) => {
    const existing = requireDeviceRow(ctx.db, idParam(c, 'id', 'Thiết bị'));
    ctx.db.delete(classDevices).where(eq(classDevices.id, existing.id)).run(); // cascade: số liệu; check-in giữ (device_id = null)
    return c.json({ ok: true, id: existing.id });
  });

  /** Cấp lại mã: mã cũ hết hiệu lực ngay */
  r.post('/devices/:id/regenerate-token', (c) => {
    const existing = requireDeviceRow(ctx.db, idParam(c, 'id', 'Thiết bị'));
    const token = generateDeviceToken();
    ctx.db.update(classDevices).set({ token: storedToken(token) }).where(eq(classDevices.id, existing.id)).run();
    logActivity(ctx, {
      action: 'update',
      entity: 'devices',
      entityId: existing.id,
      classId: existing.classId,
      summary: `Cấp lại mã thiết bị ${existing.name}`,
    });
    c.set('activityLogged', true);
    return c.json({ ...deviceWithLatest(ctx.db, requireDeviceRow(ctx.db, existing.id)), token });
  });

  /** ?from=&to= (ISO hoặc YYYY-MM-DD) &limit= (mặc định 200, tối đa 2000); mới nhất trước */
  r.get('/devices/:id/readings', (c) => {
    const existing = requireDeviceRow(ctx.db, idParam(c, 'id', 'Thiết bị'));
    const limitRaw = c.req.query('limit');
    const limit = limitRaw ? toInt(limitRaw) : DEFAULT_READINGS_LIMIT;
    if (limit === undefined || limit <= 0) throw badRequest('Tham số limit không hợp lệ', { limit: limitRaw });
    return c.json(listReadings(ctx.db, existing.id, { from: c.req.query('from') || undefined, to: c.req.query('to') || undefined, limit }));
  });

  // ---------- Check-in ----------

  /** ?date= mặc định hôm nay (giờ VN) */
  r.get('/classes/:classId/checkins', (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    return c.json(listCheckins(ctx.db, cls.id, dateQuery(c, 'date') ?? todayVN(ctx.now())));
  });

  /**
   * GVCN ghi nhận có mặt (source `manual`). Học sinh đã check-in trong ±5 phút quanh `at` được bỏ qua.
   * Trả toàn bộ check-in của ngày (giờ VN) chứa `at`.
   */
  r.post('/classes/:classId/checkins', zValidator('json', manualCheckinSchema, zodHook), (c) => {
    const cls = requireClassRow(ctx.db, idParam(c, 'classId', 'Lớp'));
    const body = c.req.valid('json');
    const at = normalizeIsoTime(body.at, ctx.now());
    const ids = [...new Set(body.studentIds)];
    const rows = requireStudentsInClass(ctx.db, cls.id, ids);
    const created = ctx.db.transaction((tx) =>
      ids
        .filter((id) => !findRecentCheckin(tx, id, at))
        .map((id) => insertCheckin(tx, { classId: cls.id, studentId: id, at, source: 'manual', deviceId: null, note: body.note })),
    );
    if (created.length) {
      const only = created.length === 1 ? rows.get(created[0]!.studentId) : undefined;
      logActivity(ctx, {
        action: 'create',
        entity: 'checkins',
        entityId: created.length === 1 ? created[0]!.id : null,
        classId: cls.id,
        studentId: only?.id ?? null,
        summary: only ? `Ghi nhận ${only.fullName} có mặt lúc ${timeVN(at)}` : `Ghi nhận ${created.length} học sinh có mặt lúc ${timeVN(at)}`,
        details: { studentIds: created.map((r) => r.studentId), at },
      });
    }
    c.set('activityLogged', true); // không tạo gì mới cũng không cần middleware ghi
    return c.json(listCheckins(ctx.db, cls.id, todayVN(new Date(at))), 201);
  });

  r.delete('/checkins/:id', (c) => {
    const existing = requireCheckinRow(ctx.db, idParam(c, 'id', 'Check-in'));
    ctx.db.delete(checkins).where(eq(checkins.id, existing.id)).run();
    return c.json({ ok: true, id: existing.id });
  });

  return r;
}
