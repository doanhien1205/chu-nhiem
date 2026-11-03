/**
 * Route công khai cho thiết bị IoT (docs/DESIGN.md mục 9.1): xác thực bằng header `X-Device-Token`
 * (hoặc `?token=` cho thiết bị đơn giản), không qua đăng nhập GVCN (`/api/iot` nằm trong PUBLIC_PATHS).
 * - Không có/sai mã → 401, thiết bị bị tắt → 403, đều với code `device_unauthorized`.
 * - Mỗi yêu cầu hợp lệ cập nhật `lastSeenAt`; lần đầu tiên ghi activity_log "Thiết bị X bắt đầu gửi dữ liệu".
 */
import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, eq } from 'drizzle-orm';
import type { AppContext } from '../context';
import { classDevices, students } from '../db/schema';
import { iotCheckinSchema, telemetrySchema } from '../../shared/schemas';
import { CHECKIN_SOURCE_LABEL } from '../../shared/labels';
import { HttpError, badRequest, notFound, zodHook } from '../lib/errors';
import { logActivity } from '../services/activity';
import type { StudentRow } from '../services/mappers';
import {
  findDeviceByToken,
  findRecentCheckin,
  findStudentByCodeCI,
  insertCheckin,
  insertReading,
  normalizeIsoTime,
  timeVN,
  toCheckin,
  type DeviceRow,
} from '../services/devices';

type IotEnv = { Variables: { device: DeviceRow } };

export function iotRoutes(ctx: AppContext): Hono<IotEnv> {
  const r = new Hono<IotEnv>();

  r.use('/iot/*', async (c, next) => {
    const token = c.req.header('x-device-token') ?? c.req.query('token') ?? '';
    const device = findDeviceByToken(ctx.db, token);
    if (!device) throw new HttpError(401, 'device_unauthorized', 'Mã thiết bị không hợp lệ');
    if (!device.isActive) throw new HttpError(403, 'device_unauthorized', 'Thiết bị đã bị vô hiệu hoá');
    const now = ctx.now().toISOString();
    ctx.db.update(classDevices).set({ lastSeenAt: now }).where(eq(classDevices.id, device.id)).run();
    if (device.lastSeenAt === null) {
      logActivity(ctx, {
        actor: 'thiet_bi',
        actorDetail: device.name,
        action: 'update',
        entity: 'devices',
        entityId: device.id,
        classId: device.classId,
        summary: `Thiết bị ${device.name} bắt đầu gửi dữ liệu`,
        details: { kind: device.kind },
      });
    }
    c.set('device', { ...device, lastSeenAt: now });
    await next();
  });

  r.get('/iot/ping', (c) => {
    const d = c.get('device');
    return c.json({ ok: true, device: { id: d.id, name: d.name, kind: d.kind } });
  });

  /** Số liệu cảm biến; `at` thiếu → bây giờ. Không ghi activity_log (tránh spam). */
  r.post('/iot/telemetry', zValidator('json', telemetrySchema, zodHook), (c) => {
    const device = c.get('device');
    const body = c.req.valid('json');
    const row = insertReading(ctx.db, device.id, normalizeIsoTime(body.at, ctx.now()), body.metrics);
    return c.json({ ok: true, readingId: row.id }, 201);
  });

  /**
   * Check-in: tìm học sinh theo `studentCode` (không phân biệt hoa thường) hoặc `studentId` trong lớp của thiết bị;
   * không có / không còn học → 404; đã check-in trong ±5 phút → { ok, duplicate: true, checkin }.
   */
  r.post('/iot/checkin', zValidator('json', iotCheckinSchema, zodHook), (c) => {
    const device = c.get('device');
    const body = c.req.valid('json');
    const at = normalizeIsoTime(body.at, ctx.now());
    let student: StudentRow | undefined;
    if (body.studentId !== undefined) {
      student = ctx.db
        .select()
        .from(students)
        .where(and(eq(students.id, body.studentId), eq(students.classId, device.classId)))
        .get();
    } else if (body.studentCode) {
      student = findStudentByCodeCI(ctx.db, device.classId, body.studentCode);
    } else {
      throw badRequest('Cần studentCode hoặc studentId');
    }
    if (!student || student.status !== 'active') throw notFound('Học sinh');

    const dup = findRecentCheckin(ctx.db, student.id, at);
    if (dup) return c.json({ ok: true, duplicate: true, checkin: toCheckin(dup, student.fullName) });

    const row = insertCheckin(ctx.db, { classId: device.classId, studentId: student.id, at, source: body.source, deviceId: device.id, note: body.note });
    logActivity(ctx, {
      actor: 'thiet_bi',
      actorDetail: device.name,
      action: 'create',
      entity: 'checkins',
      entityId: row.id,
      classId: device.classId,
      studentId: student.id,
      summary: `${student.fullName} check-in lúc ${timeVN(at)} (${CHECKIN_SOURCE_LABEL[body.source]}) qua ${device.name}`,
      details: { source: body.source, deviceId: device.id, at },
    });
    return c.json({ ok: true, checkin: toCheckin(row, student.fullName) }, 201);
  });

  return r;
}
