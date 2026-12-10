import { describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { seedDatabase } from '../../src/server/db/seed-data';
import { activityLog, students } from '../../src/server/db/schema';
import { compareVietnameseName } from '../../src/server/services/students';
import { weekRange } from '../../src/shared/dates';
import type { Alert, AttendanceRecord, Checkin, SeatingLayout, SeatingOverlay, Violation } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody, type TestApp } from './helpers';

const TODAY = '2026-10-24';
/** 08:00 giờ VN */
const NOW = `${TODAY}T01:00:00.000Z`;

function appAt(iso = NOW): TestApp {
  const t = makeTestApp();
  t.ctx.now = () => new Date(iso);
  return t;
}

const seatOf = (l: SeatingLayout, studentId: number): string | null => l.seats.find((s) => s.studentId === studentId)?.id ?? null;
/** Dòng nhật ký do service sơ đồ ghi tường minh (bỏ qua dòng của middleware tự động nếu có) */
const SEAT_LOG = /^(Chuyển|Xếp|Bỏ chỗ|Đổi chỗ|Tự xếp|Cập nhật chỗ ngồi)/;

describe('API sơ đồ chỗ ngồi', () => {
  it('GET trả [] khi chưa có; POST sinh lưới trống theo phòng (row-major), điền mặc định room, activate; GET theo id', async () => {
    const { app, request } = appAt();
    const cls = await createTestClass(app);
    expect(await json(await request(`/api/classes/${cls.id}/seating`))).toEqual([]);

    const res = await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { name: 'Sơ đồ A', room: { rows: 3, cols: 2 } }));
    expect(res.status).toBe(201);
    const layout = await json<SeatingLayout>(res);
    expect(layout).toMatchObject({ classId: cls.id, name: 'Sơ đồ A', isActive: true, note: '', createdAt: NOW, updatedAt: NOW });
    expect(layout.room).toEqual({ rows: 3, cols: 2, deskType: 'double', aisles: [], teacherDesk: 'center', door: 'front-left', windowsSide: 'left' });
    expect(layout.seats).toHaveLength(12);
    expect(layout.seats.slice(0, 4).map((s) => s.id)).toEqual(['r0c0s0', 'r0c0s1', 'r0c1s0', 'r0c1s1']);
    expect(layout.seats[4]).toEqual({ id: 'r1c0s0', row: 1, col: 0, side: 0, studentId: null, locked: false });
    expect(layout.seats.every((s) => s.studentId === null && s.locked === false)).toBe(true);

    // bàn đơn: chỉ side 0; lối đi ngoài phạm vi bị bỏ; activate=false không đổi sơ đồ đang dùng
    const single = await json<SeatingLayout>(
      await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { name: 'Đơn', room: { rows: 2, cols: 3, deskType: 'single', aisles: [1, 5] }, activate: false })),
    );
    expect(single.seats.map((s) => s.id)).toEqual(['r0c0s0', 'r0c1s0', 'r0c2s0', 'r1c0s0', 'r1c1s0', 'r1c2s0']);
    expect(single.room.aisles).toEqual([1]);
    expect(single.isActive).toBe(false);
    const list = await json<SeatingLayout[]>(await request(`/api/classes/${cls.id}/seating`));
    expect(list.map((l) => [l.id, l.isActive])).toEqual([
      [layout.id, true],
      [single.id, false],
    ]);
    expect((await json<SeatingLayout>(await request(`/api/seating/${layout.id}`))).id).toBe(layout.id);

    expect((await request('/api/seating/9999')).status).toBe(404);
    expect((await request('/api/classes/9999/seating')).status).toBe(404);
    expect((await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 0, cols: 2 } }))).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', {}))).status).toBe(400);
  });

  it('POST/PUT với seats: chuẩn hoá theo phòng, học sinh trùng chỉ giữ lần đầu, học sinh khác lớp → 400; đổi room giữ học sinh còn chỗ', async () => {
    const { app, ctx, request } = appAt();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });

    const seats = [
      { id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: an.id, locked: true },
      { id: 'r0c0s1', row: 0, col: 0, side: 1, studentId: an.id }, // trùng → bỏ
      { id: 'r1c1s1', row: 1, col: 1, side: 1, studentId: binh.id },
      { id: 'r5c5s0', row: 5, col: 5, side: 0, studentId: null }, // ngoài lưới → bỏ
    ];
    const layout = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 2, cols: 2 }, seats })));
    expect(layout.seats).toHaveLength(8);
    expect(layout.seats[0]).toEqual({ id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: an.id, locked: true });
    expect(layout.seats[1]!.studentId).toBeNull();
    expect(seatOf(layout, binh.id)).toBe('r1c1s1');

    const bad = await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 1, cols: 1 }, seats: [{ id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: foreign.id }] }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ studentIds: [foreign.id] });

    // PUT room: lưới 1×2 → Bình (r1c1s1) không còn chỗ, An giữ r0c0s0 (vẫn khoá); ghi nhật ký "Bỏ chỗ"
    const url = `/api/seating/${layout.id}`;
    const put = await request(url, jsonInit('PUT', { name: 'Sơ đồ mới', room: { rows: 1, cols: 2, deskType: 'double', aisles: [0] }, note: 'ghi chú' }));
    expect(put.status).toBe(200);
    const l2 = await json<SeatingLayout>(put);
    expect(l2).toMatchObject({ name: 'Sơ đồ mới', note: 'ghi chú', isActive: true });
    expect(l2.room).toMatchObject({ rows: 1, cols: 2, aisles: [0] });
    expect(l2.seats.map((s) => s.id)).toEqual(['r0c0s0', 'r0c0s1', 'r0c1s0', 'r0c1s1']);
    expect(l2.seats[0]).toMatchObject({ studentId: an.id, locked: true });
    expect(seatOf(l2, binh.id)).toBeNull();

    // PUT seats: chuyển An, xếp Bình
    const l3 = await json<SeatingLayout>(
      await request(url, jsonInit('PUT', { seats: l2.seats.map((s) => ({ ...s, studentId: s.id === 'r0c1s0' ? an.id : s.id === 'r0c1s1' ? binh.id : null })) })),
    );
    expect(seatOf(l3, an.id)).toBe('r0c1s0');
    expect(seatOf(l3, binh.id)).toBe('r0c1s1');
    expect(l3.seats[0]!.locked).toBe(true); // cờ khoá đi theo chỗ
    expect((await request(url, jsonInit('PUT', { seats: [{ id: 'r0c0s0', row: 0, col: 0, side: 0, studentId: foreign.id }] }))).status).toBe(400);
    expect((await request(url, jsonInit('PUT', { room: { rows: 99, cols: 1 } }))).status).toBe(400);
    expect((await request('/api/seating/9999', jsonInit('PUT', { name: 'x' }))).status).toBe(404);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .where(eq(activityLog.entity, 'seating'))
      .all()
      .filter((x) => SEAT_LOG.test(x.summary));
    expect(logs.map((x) => [x.summary, x.studentId])).toEqual([
      ['Bỏ chỗ r1c1s1 của Trần Thị Bình', binh.id],
      ['Cập nhật chỗ ngồi sơ đồ "Sơ đồ mới" (2 học sinh đổi chỗ)', null],
    ]);
    expect(logs.every((x) => x.classId === cls.id && x.entityId === layout.id && x.action === 'update')).toBe(true);
  });

  it('assign/swap: gán, chuyển, thế chỗ, bỏ chỗ, đổi chỗ (kể cả chỗ trống); ghi activity_log entity seating', async () => {
    const { app, ctx, request } = appAt();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const layout = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 2, cols: 2 } })));
    const url = `/api/seating/${layout.id}`;
    const assign = (seatId: string, studentId: number | null) => request(`${url}/assign`, jsonInit('POST', { seatId, studentId }));
    const swap = (seatA: string, seatB: string) => request(`${url}/swap`, jsonInit('POST', { seatA, seatB }));

    let l = await json<SeatingLayout>(await assign('r0c0s0', an.id));
    expect(seatOf(l, an.id)).toBe('r0c0s0');
    l = await json(await assign('r1c1s1', an.id)); // chuyển
    expect(seatOf(l, an.id)).toBe('r1c1s1');
    expect(l.seats.filter((s) => s.studentId !== null)).toHaveLength(1);
    l = await json(await assign('r1c1s1', binh.id)); // Bình thế chỗ; An chưa có chỗ cũ → rời sơ đồ
    expect(seatOf(l, binh.id)).toBe('r1c1s1');
    expect(seatOf(l, an.id)).toBeNull();
    l = await json(await assign('r0c0s0', an.id));
    l = await json(await assign('r1c1s1', an.id)); // An sang chỗ Bình, Bình về chỗ cũ của An
    expect(seatOf(l, an.id)).toBe('r1c1s1');
    expect(seatOf(l, binh.id)).toBe('r0c0s0');
    l = await json(await swap('r0c1s0', 'r1c1s1')); // đổi với chỗ trống
    expect(seatOf(l, an.id)).toBe('r0c1s0');
    l = await json(await swap('r0c0s0', 'r0c1s0')); // đổi hai học sinh
    expect(seatOf(l, an.id)).toBe('r0c0s0');
    expect(seatOf(l, binh.id)).toBe('r0c1s0');
    l = await json(await assign('r0c1s0', null)); // bỏ chỗ
    expect(seatOf(l, binh.id)).toBeNull();
    expect(l.seats.filter((s) => s.studentId !== null)).toHaveLength(1);
    expect(l.updatedAt).toBe(NOW);
    // không đổi gì → không ghi nhật ký
    expect((await assign('r0c0s0', an.id)).status).toBe(200);
    expect((await assign('r1c0s0', null)).status).toBe(200);
    expect((await swap('r1c0s0', 'r1c0s1')).status).toBe(200);

    expect((await assign('r9c9s0', an.id)).status).toBe(404);
    const bad = await assign('r0c0s0', foreign.id);
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ studentIds: [foreign.id] });
    expect((await swap('r0c0s0', 'r0c0s0')).status).toBe(400);
    expect((await swap('r0c0s0', 'zzz')).status).toBe(404);
    expect((await request(`${url}/assign`, jsonInit('POST', { seatId: 'r0c0s0' }))).status).toBe(400);
    expect((await request('/api/seating/9999/assign', jsonInit('POST', { seatId: 'r0c0s0', studentId: an.id }))).status).toBe(404);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .where(eq(activityLog.entity, 'seating'))
      .all()
      .filter((x) => SEAT_LOG.test(x.summary));
    expect(logs.map((x) => x.summary)).toEqual([
      'Xếp Nguyễn Văn An vào chỗ r0c0s0',
      'Chuyển Nguyễn Văn An từ r0c0s0 sang r1c1s1',
      'Xếp Trần Thị Bình vào chỗ r1c1s1 (Nguyễn Văn An rời chỗ)',
      'Xếp Nguyễn Văn An vào chỗ r0c0s0',
      'Chuyển Nguyễn Văn An từ r0c0s0 sang r1c1s1 (đổi chỗ với Trần Thị Bình)',
      'Chuyển Nguyễn Văn An từ r1c1s1 sang r0c1s0',
      'Đổi chỗ Trần Thị Bình (r0c0s0) với Nguyễn Văn An (r0c1s0)',
      'Bỏ chỗ r0c1s0 của Trần Thị Bình',
    ]);
    expect(logs.every((x) => x.classId === cls.id && x.entityId === layout.id && x.action === 'update' && x.actor === 'gvcn' && x.at === NOW)).toBe(true);
    expect(logs.map((x) => x.studentId)).toEqual([an.id, an.id, binh.id, an.id, an.id, an.id, null, binh.id]);
  });

  it('auto-arrange alphabet: thứ tự tên tiếng Việt từ hàng đầu, chỉ học sinh đang học, giữ chỗ khoá; random/keep_locked_shuffle theo seed; thiếu chỗ → 400 not_enough_seats', async () => {
    const { app, ctx, request } = appAt();
    const cls = await createTestClass(app);
    const names = ['Phạm Thị Dung', 'Trần Thị Bình', 'Nguyễn Văn An', 'Lê Văn Cường', 'Hoàng Văn Em'];
    const ids: Record<string, number> = {};
    for (const n of names) ids[n] = (await createTestStudent(app, cls.id, { fullName: n, status: n === 'Hoàng Văn Em' ? 'dropped' : 'active' })).id;
    const An = ids['Nguyễn Văn An']!;
    const Binh = ids['Trần Thị Bình']!;
    const Cuong = ids['Lê Văn Cường']!;
    const Dung = ids['Phạm Thị Dung']!;
    const layout = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 2, cols: 2 } })));
    const url = `/api/seating/${layout.id}`;
    const arrange = (body: unknown) => request(`${url}/auto-arrange`, jsonInit('POST', body));

    let l = await json<SeatingLayout>(await arrange({ strategy: 'alphabet' }));
    expect(l.seats.map((s) => s.studentId)).toEqual([An, Binh, Cuong, Dung, null, null, null, null]);

    // khoá Dung ở r0c0s0 → xếp lại theo tên: Dung giữ nguyên, ba bạn còn lại điền vào chỗ trống theo thứ tự
    const seats = l.seats.map((s) => (s.id === 'r0c0s0' ? { ...s, studentId: Dung, locked: true } : { ...s, studentId: null }));
    l = await json(await request(url, jsonInit('PUT', { seats })));
    expect(l.seats[0]).toMatchObject({ id: 'r0c0s0', studentId: Dung, locked: true });
    l = await json(await arrange({ strategy: 'alphabet' }));
    expect(l.seats.map((s) => s.studentId)).toEqual([Dung, An, Binh, Cuong, null, null, null, null]);

    // keep_locked_shuffle giữ Dung, cùng seed → cùng kết quả
    const r1 = await json<SeatingLayout>(await arrange({ strategy: 'keep_locked_shuffle', seed: 7 }));
    expect(r1.seats[0]!.studentId).toBe(Dung);
    expect(new Set(r1.seats.map((s) => s.studentId).filter((x) => x !== null))).toEqual(new Set([An, Binh, Cuong, Dung]));
    const r2 = await json<SeatingLayout>(await arrange({ strategy: 'keep_locked_shuffle', seed: 7 }));
    expect(r2.seats).toEqual(r1.seats);
    // random xáo toàn bộ (kể cả chỗ khoá) nhưng giữ cờ khoá
    const rnd = await json<SeatingLayout>(await arrange({ strategy: 'random', seed: 3 }));
    expect(rnd.seats[0]!.locked).toBe(true);
    expect(rnd.seats.filter((s) => s.studentId !== null)).toHaveLength(4);
    expect(new Set(rnd.seats.map((s) => s.studentId).filter((x) => x !== null))).toEqual(new Set([An, Binh, Cuong, Dung]));
    expect((await json<SeatingLayout>(await arrange({ strategy: 'random', seed: 3 }))).seats).toEqual(rnd.seats);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .all()
      .filter((x) => x.summary.startsWith('Tự xếp'));
    expect(logs.map((x) => x.summary)).toEqual([
      'Tự xếp chỗ theo thứ tự tên',
      'Tự xếp chỗ theo thứ tự tên',
      'Tự xếp chỗ theo xáo trộn (giữ chỗ cố định)',
      'Tự xếp chỗ theo xáo trộn (giữ chỗ cố định)',
      'Tự xếp chỗ theo ngẫu nhiên',
      'Tự xếp chỗ theo ngẫu nhiên',
    ]);
    expect(JSON.parse(logs[0]!.details)).toMatchObject({ strategy: 'alphabet', placed: 4 });
    expect(logs.every((x) => x.entity === 'seating' && x.classId === cls.id && x.studentId === null)).toBe(true);

    // thiếu chỗ
    const small = await json<SeatingLayout>(
      await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { name: 'Nhỏ', room: { rows: 1, cols: 1, deskType: 'single' }, activate: false })),
    );
    const bad = await request(`/api/seating/${small.id}/auto-arrange`, jsonInit('POST', { strategy: 'alphabet' }));
    expect(bad.status).toBe(400);
    const body = await json<ApiErrorBody>(bad);
    expect(body.error.code).toBe('not_enough_seats');
    expect(body.error.details).toEqual({ seats: 1, students: 4 });
    expect((await json<SeatingLayout>(await request(`/api/seating/${small.id}`))).seats[0]!.studentId).toBeNull(); // không ghi gì
    expect((await arrange({ strategy: 'xyz' })).status).toBe(400);
    expect((await request('/api/seating/9999/auto-arrange', jsonInit('POST', { strategy: 'alphabet' }))).status).toBe(404);
  });

  it('alternate_gender ghép nam–nữ cùng bàn đôi (xen kẽ bên theo bàn); by_group mỗi tổ một khối cột, chưa có tổ xếp cuối', async () => {
    const { app, ctx, request } = appAt();
    const cls = await createTestClass(app);
    const boys = ['Nguyễn Văn An', 'Lê Văn Cường', 'Hoàng Văn Em', 'Vũ Văn Giang'];
    const girls = ['Trần Thị Bình', 'Phạm Thị Dung', 'Đỗ Thị Hoa', 'Bùi Thị Lan'];
    const ids: Record<string, number> = {};
    for (const n of boys) ids[n] = (await createTestStudent(app, cls.id, { fullName: n, gender: 'nam' })).id;
    for (const n of girls) ids[n] = (await createTestStudent(app, cls.id, { fullName: n, gender: 'nu' })).id;
    const genderOf = new Map<number, string>([...boys.map((n) => [ids[n]!, 'nam'] as const), ...girls.map((n) => [ids[n]!, 'nu'] as const)]);

    const layout = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 2, cols: 2 } })));
    const l = await json<SeatingLayout>(await request(`/api/seating/${layout.id}/auto-arrange`, jsonInit('POST', { strategy: 'alternate_gender' })));
    expect(l.seats.map((s) => genderOf.get(s.studentId!))).toEqual(['nam', 'nu', 'nu', 'nam', 'nam', 'nu', 'nu', 'nam']);
    // trong mỗi giới theo thứ tự tên
    expect(l.seats.filter((s) => genderOf.get(s.studentId!) === 'nam').map((s) => s.studentId)).toEqual([ids['Nguyễn Văn An'], ids['Lê Văn Cường'], ids['Hoàng Văn Em'], ids['Vũ Văn Giang']]);
    // bàn đơn: xen kẽ theo chỗ
    const single = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 2, cols: 4, deskType: 'single' } })));
    const ls = await json<SeatingLayout>(await request(`/api/seating/${single.id}/auto-arrange`, jsonInit('POST', { strategy: 'alternate_gender' })));
    expect(ls.seats.map((s) => genderOf.get(s.studentId!))).toEqual(['nam', 'nu', 'nam', 'nu', 'nam', 'nu', 'nam', 'nu']);

    // by_group: tổ 1 = 3 bạn, tổ 2 = 3 bạn, 2 bạn chưa có tổ; phòng 3 hàng × 3 cột bàn đơn → mỗi tổ một cột, chưa tổ ở cột cuối
    const g1 = [ids['Nguyễn Văn An']!, ids['Trần Thị Bình']!, ids['Vũ Văn Giang']!];
    const g2 = [ids['Lê Văn Cường']!, ids['Phạm Thị Dung']!, ids['Bùi Thị Lan']!];
    for (const id of g1) ctx.db.update(students).set({ groupNo: 1 }).where(eq(students.id, id)).run();
    for (const id of g2) ctx.db.update(students).set({ groupNo: 2 }).where(eq(students.id, id)).run();
    const grid = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { room: { rows: 3, cols: 3, deskType: 'single' } })));
    const lg = await json<SeatingLayout>(await request(`/api/seating/${grid.id}/auto-arrange`, jsonInit('POST', { strategy: 'by_group' })));
    const col = (c: number) => lg.seats.filter((s) => s.col === c).map((s) => s.studentId);
    expect(col(0)).toEqual([ids['Nguyễn Văn An'], ids['Trần Thị Bình'], ids['Vũ Văn Giang']]); // tổ 1 theo tên: An, Bình, Giang
    expect(col(1)).toEqual([ids['Lê Văn Cường'], ids['Phạm Thị Dung'], ids['Bùi Thị Lan']]); // tổ 2: Cường, Dung, Lan
    expect(col(2)).toEqual([ids['Hoàng Văn Em'], ids['Đỗ Thị Hoa'], null]); // chưa có tổ: Em, Hoa
  });

  it('activate chỉ một sơ đồ đang dùng; duplicate tạo bản sao không active; DELETE sơ đồ đang dùng → sơ đồ khác thành đang dùng', async () => {
    const { app, request } = appAt();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const a = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { name: 'A', room: { rows: 1, cols: 2 } })));
    await request(`/api/seating/${a.id}/assign`, jsonInit('POST', { seatId: 'r0c1s1', studentId: an.id }));
    const b = await json<SeatingLayout>(await request(`/api/classes/${cls.id}/seating`, jsonInit('POST', { name: 'B', room: { rows: 1, cols: 1 } })));
    expect(b.isActive).toBe(true);
    let list = await json<SeatingLayout[]>(await request(`/api/classes/${cls.id}/seating`));
    expect(list.map((l) => [l.name, l.isActive])).toEqual([
      ['B', true],
      ['A', false],
    ]);

    const act = await request(`/api/seating/${a.id}/activate`, { method: 'POST' });
    expect(act.status).toBe(200);
    expect((await json<SeatingLayout>(act)).isActive).toBe(true);
    list = await json<SeatingLayout[]>(await request(`/api/classes/${cls.id}/seating`));
    expect(list.map((l) => [l.name, l.isActive])).toEqual([
      ['A', true],
      ['B', false],
    ]);
    expect((await request('/api/seating/9999/activate', { method: 'POST' })).status).toBe(404);

    const dup = await request(`/api/seating/${a.id}/duplicate`, { method: 'POST' });
    expect(dup.status).toBe(201);
    const copy = await json<SeatingLayout>(dup);
    expect(copy.id).not.toBe(a.id);
    expect(copy).toMatchObject({ classId: cls.id, name: 'A (bản sao)', isActive: false, room: a.room });
    expect(seatOf(copy, an.id)).toBe('r0c1s1');
    expect((await json<SeatingLayout>(await request(`/api/seating/${a.id}`))).isActive).toBe(true);
    list = await json<SeatingLayout[]>(await request(`/api/classes/${cls.id}/seating`));
    expect(list).toHaveLength(3);
    expect(list.filter((l) => l.isActive)).toHaveLength(1);

    const del = await request(`/api/seating/${a.id}`, { method: 'DELETE' });
    expect(await json(del)).toEqual({ ok: true, id: a.id });
    list = await json<SeatingLayout[]>(await request(`/api/classes/${cls.id}/seating`));
    expect(list).toHaveLength(2);
    expect(list.filter((l) => l.isActive)).toHaveLength(1);
    expect(list[0]!.isActive).toBe(true);
    expect((await request(`/api/seating/${a.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request(`/api/seating/${a.id}`)).status).toBe(404);
  });

  it('overlay: mọi học sinh đang học với absentToday (ưu tiên không phép), checkedInAt, alerts, violationsThisWeek, averageScore, birthdayToday, shortName', async () => {
    const { ctx, request } = appAt();
    const { classId } = seedDatabase(ctx.db, { today: TODAY });
    const activeRows = ctx.db
      .select()
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.status, 'active')))
      .all();

    const base = await json<SeatingOverlay>(await request(`/api/classes/${classId}/seating/overlay`));
    expect(base.date).toBe(TODAY);
    expect(base.students).toHaveLength(activeRows.length);
    expect(new Set(base.students.map((s) => s.studentId))).toEqual(new Set(activeRows.map((s) => s.id)));
    for (const s of base.students) {
      expect(typeof s.averageScore === 'number' && s.averageScore >= 0 && s.averageScore <= 10).toBe(true);
      expect(Math.abs(s.averageScore! * 10 - Math.round(s.averageScore! * 10)) < 1e-9).toBe(true);
      expect(s.groupNo).toBeGreaterThanOrEqual(1);
      expect(s.groupNo).toBeLessThanOrEqual(4);
      expect(['nam', 'nu', 'khac']).toContain(s.gender);
      expect(s.name.endsWith(s.shortName)).toBe(true);
    }
    // cảnh báo khớp với GET /alerts (chưa xử lý)
    const alerts = await json<Alert[]>(await request(`/api/classes/${classId}/alerts`));
    expect(alerts.length).toBeGreaterThan(0);
    const countFor = (id: number, sev: Alert['severity']) => alerts.filter((a) => a.studentId === id && a.severity === sev).length;
    for (const s of base.students) expect(s.alerts).toEqual({ danger: countFor(s.studentId, 'danger'), warning: countFor(s.studentId, 'warning'), info: countFor(s.studentId, 'info') });
    expect(base.students.some((s) => s.alerts.danger > 0)).toBe(true);
    // vi phạm tuần khớp với GET /violations trong tuần (thứ Hai → Chủ nhật)
    const week = weekRange(TODAY, 1);
    const viols = await json<Violation[]>(await request(`/api/classes/${classId}/violations?from=${week.from}&to=${week.to}`));
    for (const s of base.students) expect(s.violationsThisWeek).toBe(viols.filter((v) => v.studentId === s.studentId).length);
    // check-in RFID mẫu (~80% học sinh) trong ngày
    expect(base.students.filter((s) => s.checkedInAt !== null).length).toBeGreaterThanOrEqual(Math.floor(activeRows.length * 0.6));
    // chức vụ từ seed
    expect(base.students.filter((s) => s.role === 'lop_truong')).toHaveLength(1);
    expect(base.students.filter((s) => s.role === 'to_truong')).toHaveLength(4);
    // tên ngắn: trùng tên → 2 từ cuối
    const given = (n: string) => n.trim().split(/\s+/).at(-1)!.toLowerCase();
    for (const s of base.students) {
      const dup = base.students.filter((x) => given(x.name) === given(s.name)).length > 1;
      expect(s.shortName.split(' ')).toHaveLength(dup ? 2 : 1);
    }

    // ghi chuyên cần hôm nay: s1 có phép; s2 có phép sáng + không phép chiều → khong_phep
    const [s1, s2] = base.students as [SeatingOverlay['students'][number], SeatingOverlay['students'][number]];
    const att = await request(
      `/api/classes/${classId}/attendance`,
      jsonInit('PUT', {
        date: TODAY,
        entries: [
          { studentId: s1.studentId, session: 'sang', kind: 'co_phep', reason: 'Ốm' },
          { studentId: s2.studentId, session: 'sang', kind: 'co_phep' },
          { studentId: s2.studentId, session: 'chieu', kind: 'khong_phep' },
        ],
      }),
    );
    expect(att.status).toBe(200);
    ctx.db.update(students).set({ dob: '2014-10-24' }).where(eq(students.id, s1.studentId)).run();
    // check-in thủ công cho s1 lúc 07:30 VN
    const at = `${TODAY}T00:30:00.000Z`;
    const manual = await request(`/api/classes/${classId}/checkins`, jsonInit('POST', { studentIds: [s1.studentId], at }));
    expect(manual.status).toBe(201);
    expect((await json<Checkin[]>(manual)).some((c) => c.studentId === s1.studentId && c.at === at)).toBe(true);

    const ov = await json<SeatingOverlay>(await request(`/api/classes/${classId}/seating/overlay?date=${TODAY}`));
    const o1 = ov.students.find((x) => x.studentId === s1.studentId)!;
    const o2 = ov.students.find((x) => x.studentId === s2.studentId)!;
    expect(o1.absentToday).toBe('co_phep');
    expect(o2.absentToday).toBe('khong_phep');
    expect(o1.birthdayToday).toBe(true);
    expect(o1.checkedInAt).not.toBeNull();
    expect(o1.checkedInAt! <= at).toBe(true); // check-in đầu tiên trong ngày (RFID 6:45–7:05 nếu có, không thì 07:30)
    // mọi học sinh có bản ghi nghỉ hôm nay (kể cả từ dữ liệu mẫu) đều được đánh dấu
    const todayAbsent = await json<AttendanceRecord[]>(await request(`/api/classes/${classId}/attendance?from=${TODAY}&to=${TODAY}`));
    expect(new Set(ov.students.filter((x) => x.absentToday !== null).map((x) => x.studentId))).toEqual(new Set(todayAbsent.map((a) => a.studentId)));

    // ngày ngoài năm học: không nghỉ, không check-in, không vi phạm tuần; HK2 chưa có điểm → averageScore null
    const far = await json<SeatingOverlay>(await request(`/api/classes/${classId}/seating/overlay?date=2027-06-01`));
    expect(far.date).toBe('2027-06-01');
    expect(far.students).toHaveLength(activeRows.length);
    expect(far.students.every((x) => x.absentToday === null && x.checkedInAt === null && x.violationsThisWeek === 0 && x.averageScore === null && !x.birthdayToday)).toBe(true);

    expect((await request(`/api/classes/${classId}/seating/overlay?date=24-10-2026`)).status).toBe(400);
    expect((await request('/api/classes/9999/seating/overlay')).status).toBe(404);
  });

  it('seedDatabase: lớp mẫu có 1 sơ đồ đang dùng 6×4 bàn đôi, ≥ 35 học sinh có chỗ theo thứ tự tên, 2 chỗ khoá, tổ theo cột, ban cán sự', async () => {
    const { ctx, request } = appAt();
    const { classId } = seedDatabase(ctx.db, { today: TODAY });
    const list = await json<SeatingLayout[]>(await request(`/api/classes/${classId}/seating`));
    expect(list).toHaveLength(1);
    const l = list[0]!;
    expect(l.isActive).toBe(true);
    expect(l.room).toEqual({ rows: 6, cols: 4, deskType: 'double', aisles: [1], teacherDesk: 'center', door: 'front-left', windowsSide: 'left' });
    expect(l.seats).toHaveLength(48);
    expect(l.seats.filter((s) => s.locked).map((s) => s.id)).toEqual(['r0c1s1', 'r0c2s0']);

    const rows = ctx.db.select().from(students).where(eq(students.classId, classId)).all();
    const byId = new Map(rows.map((r) => [r.id, r]));
    const seated = l.seats.filter((s) => s.studentId !== null);
    expect(seated.length).toBeGreaterThanOrEqual(35);
    expect(seated.length).toBe(rows.filter((r) => r.status === 'active').length);
    expect(new Set(seated.map((s) => s.studentId)).size).toBe(seated.length);
    expect(seated.every((s) => byId.get(s.studentId!)!.status === 'active')).toBe(true);
    // điền từ hàng đầu theo thứ tự tên tiếng Việt
    expect(seated.map((s) => s.id)).toEqual(l.seats.slice(0, seated.length).map((s) => s.id));
    for (let i = 1; i < seated.length; i++) {
      expect(compareVietnameseName(byId.get(seated[i - 1]!.studentId!)!.fullName, byId.get(seated[i]!.studentId!)!.fullName)).toBeLessThanOrEqual(0);
    }
    // tổ theo cột, ban cán sự
    for (const s of seated) expect(byId.get(s.studentId!)!.groupNo).toBe(s.col + 1);
    const roles = rows.map((r) => r.role);
    for (const role of ['lop_truong', 'lop_pho_hoc_tap', 'lop_pho_lao_dong', 'thu_quy', 'sao_do']) expect(roles.filter((x) => x === role)).toHaveLength(1);
    expect(roles.filter((x) => x === 'to_truong')).toHaveLength(4);
    expect(rows.filter((r) => r.role === 'to_truong').map((r) => r.groupNo).sort()).toEqual([1, 2, 3, 4]);
  });
});
