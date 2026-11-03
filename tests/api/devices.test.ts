import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { seedDatabase } from '../../src/server/db/seed-data';
import { activityLog, classDevices, deviceReadings, students } from '../../src/server/db/schema';
import type { Checkin, ClassDevice, ClassDeviceWithToken, DeviceReading } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';
/** 07:00 giờ VN */
const NOW = `${TODAY}T00:00:00.000Z`;

function appAt(iso = NOW): TestApp {
  const t = makeTestApp();
  t.ctx.now = () => new Date(iso);
  return t;
}

/** Thêm header X-Device-Token vào RequestInit */
function withToken(token: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...((init.headers as Record<string, string> | undefined) ?? {}), 'X-Device-Token': token } };
}

async function createDevice(t: TestApp, classId: number, body: Record<string, unknown>): Promise<ClassDeviceWithToken> {
  const res = await t.request(`/api/classes/${classId}/devices`, jsonInit('POST', body));
  if (res.status !== 201) throw new Error(`createDevice thất bại: ${res.status} ${await res.text()}`);
  return json<ClassDeviceWithToken>(res);
}

describe('API thiết bị', () => {
  it('POST trả token một lần (64 hex) + tokenMasked, DB chỉ lưu hash:last4; GET không lộ token; PUT; regenerate làm mã cũ hết hiệu lực; DELETE', async () => {
    const t = appAt();
    const { app, ctx, request } = t;
    const cls = await createTestClass(app);
    const res = await request(
      `/api/classes/${cls.id}/devices`,
      jsonInit('POST', { name: 'Camera bảng', kind: 'camera', streamType: 'hls', streamUrl: 'https://example.com/live.m3u8', position: { x: 1, z: -2 } }),
    );
    expect(res.status).toBe(201);
    const dev = await json<ClassDeviceWithToken>(res);
    expect(dev.token).toMatch(/^[0-9a-f]{64}$/);
    expect(dev.tokenMasked).toBe('••••' + dev.token.slice(-4));
    expect(dev).toMatchObject({
      classId: cls.id,
      kind: 'camera',
      name: 'Camera bảng',
      streamType: 'hls',
      streamUrl: 'https://example.com/live.m3u8',
      isActive: true,
      note: '',
      lastSeenAt: null,
      latestReading: null,
      createdAt: NOW,
      position: { x: 1, y: 2.5, z: -2, ry: 0 },
    });
    const row = ctx.db.select().from(classDevices).where(eq(classDevices.id, dev.id)).get()!;
    expect(row.token).toBe(`${createHash('sha256').update(dev.token).digest('hex')}:${dev.token.slice(-4)}`);
    expect(row.token.includes(dev.token)).toBe(false);

    const list = await json<ClassDevice[]>(await request(`/api/classes/${cls.id}/devices`));
    expect(list).toHaveLength(1);
    expect('token' in list[0]!).toBe(false);
    expect(list[0]!.tokenMasked).toBe(dev.tokenMasked);

    const ping = await request('/api/iot/ping', withToken(dev.token));
    expect(ping.status).toBe(200);
    expect(await json(ping)).toEqual({ ok: true, device: { id: dev.id, name: 'Camera bảng', kind: 'camera' } });

    const put = await request(`/api/devices/${dev.id}`, jsonInit('PUT', { name: 'Camera cửa', position: { x: 5 }, note: 'góc cửa' }));
    expect(put.status).toBe(200);
    const updated = await json<ClassDevice>(put);
    expect(updated).toMatchObject({ name: 'Camera cửa', note: 'góc cửa', kind: 'camera', streamType: 'hls', position: { x: 5, y: 2.5, z: 0, ry: 0 } });
    expect('token' in updated).toBe(false);
    expect(updated.tokenMasked).toBe(dev.tokenMasked);

    const re = await request(`/api/devices/${dev.id}/regenerate-token`, { method: 'POST' });
    expect(re.status).toBe(200);
    const re2 = await json<ClassDeviceWithToken>(re);
    expect(re2.token).toMatch(/^[0-9a-f]{64}$/);
    expect(re2.token).not.toBe(dev.token);
    expect(re2.tokenMasked).toBe('••••' + re2.token.slice(-4));
    const old = await request('/api/iot/ping', withToken(dev.token));
    expect(old.status).toBe(401);
    expect((await json<ApiErrorBody>(old)).error.code).toBe('device_unauthorized');
    expect((await request('/api/iot/ping', withToken(re2.token))).status).toBe(200);

    expect(await json(await request(`/api/devices/${dev.id}`, { method: 'DELETE' }))).toEqual({ ok: true, id: dev.id });
    expect(await json(await request(`/api/classes/${cls.id}/devices`))).toEqual([]);
    expect((await request('/api/iot/ping', withToken(re2.token))).status).toBe(401);
    expect((await request(`/api/devices/${dev.id}`, jsonInit('PUT', { name: 'x' }))).status).toBe(404);
    expect((await request(`/api/devices/${dev.id}/regenerate-token`, { method: 'POST' })).status).toBe(404);
    expect((await request(`/api/classes/${cls.id}/devices`, jsonInit('POST', { kind: 'camera' }))).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/devices`, jsonInit('POST', { name: 'x', kind: 'tv' }))).status).toBe(400);
    expect((await request('/api/classes/9999/devices')).status).toBe(404);
  });

  it('IoT telemetry: token đúng (header hoặc ?token=) lưu số liệu, cập nhật lastSeenAt, log "bắt đầu gửi dữ liệu" một lần; thiếu/sai → 401; thiết bị tắt → 403', async () => {
    const t = appAt();
    const { app, ctx, request } = t;
    const cls = await createTestClass(app);
    const dev = await createDevice(t, cls.id, { name: 'Cảm biến', kind: 'sensor' });

    const noToken = await request('/api/iot/telemetry', jsonInit('POST', { metrics: { temperature: 28 } }));
    expect(noToken.status).toBe(401);
    expect((await json<ApiErrorBody>(noToken)).error.code).toBe('device_unauthorized');
    expect((await request('/api/iot/telemetry', withToken('sai', jsonInit('POST', { metrics: { temperature: 28 } })))).status).toBe(401);
    expect((await request('/api/iot/ping?token=sai')).status).toBe(401);
    expect(ctx.db.select().from(deviceReadings).all()).toHaveLength(0);
    expect(ctx.db.select().from(activityLog).all().filter((x) => x.actor === 'thiet_bi')).toHaveLength(0);

    const ok = await request('/api/iot/telemetry', withToken(dev.token, jsonInit('POST', { metrics: { temperature: 28.5, humidity: 60, door: 'open', ok: true } })));
    expect(ok.status).toBe(201);
    const b1 = await json<{ ok: boolean; readingId: number }>(ok);
    expect(b1.ok).toBe(true);
    expect(b1.readingId).toBeGreaterThan(0);

    const ok2 = await request(`/api/iot/telemetry?token=${dev.token}`, jsonInit('POST', { at: `${TODAY}T00:30:00Z`, metrics: { temperature: 29 } }));
    expect(ok2.status).toBe(201);
    const b2 = await json<{ ok: boolean; readingId: number }>(ok2);

    expect((await request('/api/iot/telemetry', withToken(dev.token, jsonInit('POST', { at: 'hôm qua', metrics: {} })))).status).toBe(400);
    expect((await request('/api/iot/telemetry', withToken(dev.token, jsonInit('POST', { metrics: { a: [1] } })))).status).toBe(400);
    expect((await request('/api/iot/telemetry', withToken(dev.token, jsonInit('POST', {})))).status).toBe(400);

    const readings = await json<DeviceReading[]>(await request(`/api/devices/${dev.id}/readings`));
    expect(readings.map((r) => [r.id, r.deviceId, r.at])).toEqual([
      [b2.readingId, dev.id, `${TODAY}T00:30:00.000Z`],
      [b1.readingId, dev.id, NOW],
    ]);
    expect(readings[1]!.metrics).toEqual({ temperature: 28.5, humidity: 60, door: 'open', ok: true });

    const list = await json<ClassDevice[]>(await request(`/api/classes/${cls.id}/devices`));
    expect(list[0]!.lastSeenAt).toBe(NOW);
    expect(list[0]!.latestReading).toMatchObject({ id: b2.readingId, metrics: { temperature: 29 } });

    const logs = ctx.db
      .select()
      .from(activityLog)
      .all()
      .filter((x) => x.actor === 'thiet_bi');
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorDetail: 'Cảm biến',
      action: 'update',
      entity: 'devices',
      entityId: dev.id,
      classId: cls.id,
      studentId: null,
      summary: 'Thiết bị Cảm biến bắt đầu gửi dữ liệu',
      at: NOW,
    });

    await request(`/api/devices/${dev.id}`, jsonInit('PUT', { isActive: false }));
    const off = await request('/api/iot/ping', withToken(dev.token));
    expect(off.status).toBe(403);
    expect((await json<ApiErrorBody>(off)).error.code).toBe('device_unauthorized');
    expect((await request('/api/iot/telemetry', withToken(dev.token, jsonInit('POST', { metrics: { temperature: 30 } })))).status).toBe(403);
    expect(ctx.db.select().from(deviceReadings).all()).toHaveLength(2);
  });

  it('readings: mới nhất trước, limit mặc định 200, ?limit=, from/to theo ISO hoặc theo ngày (giờ VN)', async () => {
    const t = appAt();
    const { app, ctx, request } = t;
    const cls = await createTestClass(app);
    const dev = await createDevice(t, cls.id, { name: 'Cảm biến', kind: 'sensor' });
    const other = await createDevice(t, cls.id, { name: 'Khác', kind: 'other' });
    const iso = (i: number) => new Date(Date.parse(NOW) + i * 60_000).toISOString();
    for (let i = 0; i < 250; i++) ctx.db.insert(deviceReadings).values({ deviceId: dev.id, at: iso(i), metrics: JSON.stringify({ i }) }).run();
    ctx.db.insert(deviceReadings).values({ deviceId: other.id, at: iso(0), metrics: '{"x":1}' }).run();
    const url = `/api/devices/${dev.id}/readings`;

    const all = await json<DeviceReading[]>(await request(url));
    expect(all).toHaveLength(200);
    expect(all[0]!.metrics).toEqual({ i: 249 });
    expect(all[199]!.metrics).toEqual({ i: 50 });
    expect(all.every((r) => r.deviceId === dev.id)).toBe(true);
    expect((await json<DeviceReading[]>(await request(`${url}?limit=2`))).map((r) => r.metrics.i)).toEqual([249, 248]);
    expect((await json<DeviceReading[]>(await request(`${url}?from=${iso(10)}&to=${iso(12)}&limit=10`))).map((r) => r.metrics.i)).toEqual([12, 11, 10]);
    expect(await json<DeviceReading[]>(await request(`${url}?from=${TODAY}&to=${TODAY}&limit=1000`))).toHaveLength(250);
    expect(await json<DeviceReading[]>(await request(`${url}?from=2026-10-25`))).toEqual([]);
    expect(await json<DeviceReading[]>(await request(`${url}?to=2026-10-23`))).toEqual([]);
    expect((await json<DeviceReading[]>(await request(`${url}?limit=5000`))).length).toBeLessThanOrEqual(2000);
    expect((await request(`${url}?limit=abc`)).status).toBe(400);
    expect((await request(`${url}?limit=0`)).status).toBe(400);
    expect((await request(`${url}?from=xyz`)).status).toBe(400);
    expect((await request('/api/devices/9999/readings')).status).toBe(404);

    const devices = await json<ClassDevice[]>(await request(`/api/classes/${cls.id}/devices`));
    expect(devices.map((d) => d.latestReading?.metrics)).toEqual([{ i: 249 }, { x: 1 }]);
  });

  it('IoT check-in theo studentCode (không phân biệt hoa thường) hoặc studentId; trùng trong 5 phút → duplicate; không có/thôi học → 404; GET/DELETE checkins; activity_log actor thiet_bi', async () => {
    const t = appAt();
    const { app, ctx, request } = t;
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An', code: 'HS001' });
    const dropped = await createTestStudent(app, cls.id, { fullName: 'Hoàng Văn Em', code: 'HS002', status: 'dropped' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ', code: 'HS001' });
    const reader = await createDevice(t, cls.id, { name: 'Cổng lớp', kind: 'rfid' });
    const checkin = (body: unknown) => request('/api/iot/checkin', withToken(reader.token, jsonInit('POST', body)));

    const r1 = await checkin({ studentCode: 'hs001' });
    expect(r1.status).toBe(201);
    const b1 = await json<{ ok: boolean; duplicate?: boolean; checkin: Checkin }>(r1);
    expect(b1.ok).toBe(true);
    expect(b1.duplicate).toBeUndefined();
    expect(b1.checkin).toMatchObject({ classId: cls.id, studentId: an.id, studentName: 'Nguyễn Văn An', at: NOW, source: 'rfid', deviceId: reader.id, note: '' });

    // quẹt lại sau 3 phút → trùng, không tạo bản ghi mới
    ctx.now = () => new Date(Date.parse(NOW) + 3 * 60_000);
    const r2 = await checkin({ studentCode: 'HS001' });
    expect(r2.status).toBe(200);
    expect(await json(r2)).toMatchObject({ ok: true, duplicate: true, checkin: { id: b1.checkin.id, at: NOW } });
    // sau 6 phút → bản ghi mới (theo studentId, nguồn qr, có ghi chú, at tự gửi)
    ctx.now = () => new Date(Date.parse(NOW) + 6 * 60_000);
    const r3 = await checkin({ studentId: an.id, source: 'qr', note: 'cổng sau', at: `${TODAY}T00:06:30Z` });
    expect(r3.status).toBe(201);
    const b3 = await json<{ ok: boolean; checkin: Checkin }>(r3);
    expect(b3.checkin).toMatchObject({ studentId: an.id, at: `${TODAY}T00:06:30.000Z`, source: 'qr', note: 'cổng sau', deviceId: reader.id });
    expect(b3.checkin.id).not.toBe(b1.checkin.id);

    for (const body of [{ studentCode: 'HS999' }, { studentCode: 'HS002' }, { studentId: dropped.id }, { studentId: foreign.id }, { studentId: 9999 }]) {
      const res = await checkin(body);
      expect(res.status, JSON.stringify(body)).toBe(404);
      expect((await json<ApiErrorBody>(res)).error.code).toBe('not_found');
    }
    expect((await checkin({})).status).toBe(400);
    expect((await checkin({ studentCode: 'HS001', source: 'telepathy' })).status).toBe(400);
    expect((await checkin({ studentCode: 'HS001', at: 'x' })).status).toBe(400);
    expect((await request('/api/iot/checkin', jsonInit('POST', { studentCode: 'HS001' }))).status).toBe(401);

    const day = await json<Checkin[]>(await request(`/api/classes/${cls.id}/checkins?date=${TODAY}`));
    expect(day.map((c) => c.id)).toEqual([b1.checkin.id, b3.checkin.id]);
    expect(day[0]).toEqual(b1.checkin);
    expect(await json<Checkin[]>(await request(`/api/classes/${cls.id}/checkins`))).toEqual(day); // mặc định hôm nay (giờ VN)
    expect(await json<Checkin[]>(await request(`/api/classes/${cls.id}/checkins?date=2026-10-23`))).toEqual([]);
    expect(await json<Checkin[]>(await request(`/api/classes/${other.id}/checkins?date=${TODAY}`))).toEqual([]);
    expect((await request(`/api/classes/${cls.id}/checkins?date=hôm-nay`)).status).toBe(400);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .all()
      .filter((x) => x.actor === 'thiet_bi' && x.entity === 'checkins');
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({
      actorDetail: 'Cổng lớp',
      action: 'create',
      entityId: b1.checkin.id,
      classId: cls.id,
      studentId: an.id,
      summary: 'Nguyễn Văn An check-in lúc 07:00 (Thẻ RFID) qua Cổng lớp',
    });
    expect(logs[1]!.summary).toBe('Nguyễn Văn An check-in lúc 07:06 (Mã QR) qua Cổng lớp');
    expect((await json<ClassDevice[]>(await request(`/api/classes/${cls.id}/devices`)))[0]!.lastSeenAt).toBe(new Date(Date.parse(NOW) + 6 * 60_000).toISOString());

    expect(await json(await request(`/api/checkins/${b1.checkin.id}`, { method: 'DELETE' }))).toEqual({ ok: true, id: b1.checkin.id });
    expect((await request(`/api/checkins/${b1.checkin.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await json<Checkin[]>(await request(`/api/classes/${cls.id}/checkins?date=${TODAY}`))).map((c) => c.id)).toEqual([b3.checkin.id]);
    // xoá thiết bị → check-in giữ lại với deviceId null
    await request(`/api/devices/${reader.id}`, { method: 'DELETE' });
    expect((await json<Checkin[]>(await request(`/api/classes/${cls.id}/checkins?date=${TODAY}`)))[0]).toMatchObject({ id: b3.checkin.id, deviceId: null });
  });

  it('check-in thủ công: POST studentIds (source manual, bỏ qua trùng 5 phút) trả danh sách của ngày; học sinh khác lớp → 400', async () => {
    const { app, ctx, request } = appAt();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/checkins`;

    const res = await request(url, jsonInit('POST', { studentIds: [an.id, binh.id, an.id], note: 'Điểm danh đầu giờ' }));
    expect(res.status).toBe(201);
    const list = await json<Checkin[]>(res);
    expect(list.map((c) => [c.studentId, c.studentName, c.source, c.note, c.deviceId, c.at, c.classId])).toEqual([
      [an.id, 'Nguyễn Văn An', 'manual', 'Điểm danh đầu giờ', null, NOW, cls.id],
      [binh.id, 'Trần Thị Bình', 'manual', 'Điểm danh đầu giờ', null, NOW, cls.id],
    ]);
    // lặp lại ngay → không tạo thêm
    expect(await json<Checkin[]>(await request(url, jsonInit('POST', { studentIds: [an.id] })))).toHaveLength(2);
    // ngày khác → trả danh sách ngày đó
    const prev = await json<Checkin[]>(await request(url, jsonInit('POST', { studentIds: [an.id], at: '2026-10-23T01:00:00Z' })));
    expect(prev.map((c) => [c.studentId, c.at])).toEqual([[an.id, '2026-10-23T01:00:00.000Z']]);
    expect(await json<Checkin[]>(await request(`${url}?date=${TODAY}`))).toHaveLength(2);

    const bad = await request(url, jsonInit('POST', { studentIds: [an.id, foreign.id] }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ studentIds: [foreign.id] });
    expect(await json<Checkin[]>(await request(`${url}?date=${TODAY}`))).toHaveLength(2); // không ghi gì
    expect((await request(url, jsonInit('POST', { studentIds: [] }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentIds: [an.id], at: 'x' }))).status).toBe(400);
    expect((await request('/api/classes/9999/checkins', jsonInit('POST', { studentIds: [an.id] }))).status).toBe(404);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .all()
      .filter((x) => x.entity === 'checkins' && x.summary.startsWith('Ghi nhận'));
    expect(logs.map((x) => [x.summary, x.studentId, x.actor])).toEqual([
      ['Ghi nhận 2 học sinh có mặt lúc 07:00', null, 'gvcn'],
      ['Ghi nhận Nguyễn Văn An có mặt lúc 08:00', an.id, 'gvcn'],
    ]);
  });

  it('seedDatabase: 3 thiết bị demo (token demo hoạt động, ghi trong note), 48 số liệu cảm biến trong ngày, check-in RFID 6:45–7:05 cho ~80% học sinh', async () => {
    const { ctx, request } = appAt(`${TODAY}T08:00:00Z`);
    const { classId } = seedDatabase(ctx.db, { today: TODAY });
    const list = await json<ClassDevice[]>(await request(`/api/classes/${classId}/devices`));
    expect(list.map((d) => [d.kind, d.name, d.isActive])).toEqual([
      ['camera', 'Camera bảng', true],
      ['sensor', 'Cảm biến môi trường', true],
      ['rfid', 'Cổng lớp', true],
    ]);
    const [camera, sensor, reader] = list as [ClassDevice, ClassDevice, ClassDevice];
    expect(camera).toMatchObject({ streamType: 'hls', streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', position: { x: 0, y: 2.6, z: -3.5, ry: 0 }, lastSeenAt: null, latestReading: null });
    expect(camera.note).toContain('Token demo: demo-camera-token');
    expect(sensor.note).toContain('Token demo: demo-sensor-token');
    expect(reader.note).toContain('Token demo: demo-rfid-token');
    expect(camera.tokenMasked).toBe('••••oken');

    for (const [token, id] of [
      ['demo-camera-token', camera.id],
      ['demo-sensor-token', sensor.id],
      ['demo-rfid-token', reader.id],
    ] as const) {
      const ping = await request('/api/iot/ping', withToken(token));
      expect(ping.status).toBe(200);
      expect((await json<{ device: { id: number } }>(ping)).device.id).toBe(id);
    }

    const readings = await json<DeviceReading[]>(await request(`/api/devices/${sensor.id}/readings?from=${TODAY}&to=${TODAY}`));
    expect(readings).toHaveLength(48);
    expect(readings[0]!.at).toBe(`${TODAY}T16:30:00.000Z`); // 23:30 VN
    expect(readings[47]!.at).toBe(`2026-10-23T17:00:00.000Z`); // 00:00 VN
    expect(sensor.lastSeenAt).toBe(readings[0]!.at);
    expect(sensor.latestReading?.id).toBe(readings[0]!.id);
    for (const r of readings) {
      const m = r.metrics as Record<string, number>;
      expect(m.temperature).toBeGreaterThanOrEqual(26);
      expect(m.temperature).toBeLessThanOrEqual(31);
      expect(m.humidity).toBeGreaterThanOrEqual(55);
      expect(m.humidity).toBeLessThanOrEqual(75);
      expect(m.noise).toBeGreaterThanOrEqual(40);
      expect(m.noise).toBeLessThanOrEqual(70);
      expect(m.co2).toBeGreaterThanOrEqual(500);
      expect(m.co2).toBeLessThanOrEqual(1100);
    }

    const activeCount = ctx.db
      .select()
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.status, 'active')))
      .all().length;
    const cks = await json<Checkin[]>(await request(`/api/classes/${classId}/checkins?date=${TODAY}`));
    expect(cks.length).toBeGreaterThanOrEqual(Math.floor(activeCount * 0.6));
    expect(cks.length).toBeLessThanOrEqual(activeCount);
    expect(new Set(cks.map((c) => c.studentId)).size).toBe(cks.length);
    expect(cks.every((c) => c.source === 'rfid' && c.deviceId === reader.id && c.studentName !== '')).toBe(true);
    expect(cks.every((c) => c.at >= '2026-10-23T23:45:00.000Z' && c.at <= `${TODAY}T00:05:59.999Z`)).toBe(true);
    for (let i = 1; i < cks.length; i++) expect(cks[i - 1]!.at <= cks[i]!.at).toBe(true);
    expect(reader.lastSeenAt).toBe(cks[cks.length - 1]!.at);
  });
});
