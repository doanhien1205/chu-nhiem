import { describe, expect, it } from 'vitest';
import { attendance } from '../../src/server/db/schema';
import type { AttendanceRecord, AttendanceSummaryRow } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /attendance', () => {
  it('PUT: upsert theo UNIQUE(học sinh, ngày, buổi), kind null xoá, trả bản ghi của ngày; học sinh khác lớp → 400', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/attendance`;
    const put = (date: string, entries: unknown[]) => request(url, jsonInit('PUT', { date, entries }));

    const r1 = await put('2026-10-19', [
      { studentId: an.id, session: 'sang', kind: 'co_phep', reason: 'Ốm' },
      { studentId: binh.id, session: 'chieu', kind: 'khong_phep' },
    ]);
    expect(r1.status).toBe(200);
    const day1 = await json<AttendanceRecord[]>(r1);
    expect(day1.map((r) => [r.studentId, r.session, r.kind, r.reason])).toEqual([
      [an.id, 'sang', 'co_phep', 'Ốm'],
      [binh.id, 'chieu', 'khong_phep', ''],
    ]);
    expect(day1.every((r) => r.date === '2026-10-19' && r.createdAt)).toBe(true);
    const anId = day1[0]!.id;

    // ghi lại cùng (học sinh, ngày, buổi) → cập nhật tại chỗ (giữ id), không gửi reason → giữ lý do cũ
    const day2 = await json<AttendanceRecord[]>(await put('2026-10-19', [{ studentId: an.id, session: 'sang', kind: 'khong_phep' }]));
    expect(day2).toHaveLength(2);
    expect(day2[0]).toMatchObject({ id: anId, kind: 'khong_phep', reason: 'Ốm' });
    const day3 = await json<AttendanceRecord[]>(await put('2026-10-19', [{ studentId: an.id, session: 'sang', kind: 'co_phep', reason: '' }]));
    expect(day3[0]).toMatchObject({ id: anId, kind: 'co_phep', reason: '' });

    // kind null → xoá
    const day4 = await json<AttendanceRecord[]>(await put('2026-10-19', [{ studentId: binh.id, session: 'chieu', kind: null }]));
    expect(day4.map((r) => r.studentId)).toEqual([an.id]);
    const day5 = await json<AttendanceRecord[]>(
      await put('2026-10-19', [
        { studentId: an.id, session: 'sang', kind: null },
        { studentId: an.id, session: 'chieu', kind: 'co_phep', reason: 'Khám bệnh' },
      ]),
    );
    expect(day5.map((r) => [r.studentId, r.session, r.reason])).toEqual([[an.id, 'chieu', 'Khám bệnh']]);
    expect((await put('2026-10-19', [{ studentId: an.id, session: 'sang', kind: null }])).status).toBe(200); // xoá bản ghi không có: không lỗi
    expect(ctx.db.select().from(attendance).all()).toHaveLength(1); // UNIQUE: không có bản ghi trùng

    // ngày khác không ảnh hưởng; trả về chỉ bản ghi của ngày được ghi
    const other2 = await json<AttendanceRecord[]>(await put('2026-10-20', [{ studentId: binh.id, session: 'sang', kind: 'khong_phep' }]));
    expect(other2.map((r) => [r.studentId, r.date])).toEqual([[binh.id, '2026-10-20']]);
    expect(ctx.db.select().from(attendance).all()).toHaveLength(2);

    // học sinh khác lớp → 400, cả lô không được ghi (transaction)
    const bad = await put('2026-10-21', [
      { studentId: an.id, session: 'sang', kind: 'co_phep' },
      { studentId: foreign.id, session: 'sang', kind: 'co_phep' },
    ]);
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.details).toEqual({ studentIds: [foreign.id] });
    expect(ctx.db.select().from(attendance).all()).toHaveLength(2);

    expect((await put('19/10/2026', [])).status).toBe(400);
    expect((await put('2026-10-21', [{ studentId: an.id, session: 'toi', kind: 'co_phep' }])).status).toBe(400);
    expect((await put('2026-10-21', [{ studentId: an.id, session: 'sang', kind: 'x' }])).status).toBe(400);
    expect((await request(url, jsonInit('PUT', { date: '2026-10-21' }))).status).toBe(400);
    expect((await request('/api/classes/9999/attendance', jsonInit('PUT', { date: '2026-10-21', entries: [] }))).status).toBe(404);
  });

  it('GET: lọc from/to/studentId; sắp xếp ngày, học sinh, sáng trước chiều', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/attendance`;
    await request(
      url,
      jsonInit('PUT', {
        date: '2026-10-19',
        entries: [
          { studentId: an.id, session: 'chieu', kind: 'co_phep' }, // ghi chiều trước để kiểm tra thứ tự buổi
          { studentId: binh.id, session: 'sang', kind: 'khong_phep' },
          { studentId: an.id, session: 'sang', kind: 'co_phep' },
        ],
      }),
    );
    await request(url, jsonInit('PUT', { date: '2026-10-21', entries: [{ studentId: an.id, session: 'sang', kind: 'khong_phep' }] }));
    await request(url, jsonInit('PUT', { date: '2026-10-20', entries: [{ studentId: binh.id, session: 'sang', kind: 'co_phep' }] }));
    await request(`/api/classes/${other.id}/attendance`, jsonInit('PUT', { date: '2026-10-20', entries: [{ studentId: foreign.id, session: 'sang', kind: 'co_phep' }] }));

    const all = await json<AttendanceRecord[]>(await request(url));
    expect(all.map((r) => [r.date, r.studentId, r.session])).toEqual([
      ['2026-10-19', an.id, 'sang'],
      ['2026-10-19', an.id, 'chieu'],
      ['2026-10-19', binh.id, 'sang'],
      ['2026-10-20', binh.id, 'sang'],
      ['2026-10-21', an.id, 'sang'],
    ]);
    expect((await json<AttendanceRecord[]>(await request(`${url}?from=2026-10-20`))).length).toBe(2);
    expect((await json<AttendanceRecord[]>(await request(`${url}?to=2026-10-19`))).length).toBe(3);
    expect((await json<AttendanceRecord[]>(await request(`${url}?from=2026-10-20&to=2026-10-20`))).map((r) => r.studentId)).toEqual([binh.id]);
    expect((await json<AttendanceRecord[]>(await request(`${url}?studentId=${binh.id}`))).map((r) => r.date)).toEqual(['2026-10-19', '2026-10-20']);
    expect((await json<AttendanceRecord[]>(await request(`${url}?studentId=${foreign.id}`)))).toEqual([]); // không lộ dữ liệu lớp khác
    expect((await request(`${url}?from=2026-10-21&to=2026-10-20`)).status).toBe(400);
    expect((await request(`${url}?from=abc`)).status).toBe(400);
    expect((await request(`${url}?studentId=x`)).status).toBe(400);
    expect((await request('/api/classes/9999/attendance')).status).toBe(404);
  });

  it('GET summary: total/excused/unexcused/bySemester/remainingTo45; chỉ học sinh đang học; sắp total desc rồi tên; from/to; absenceLimit', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app); // HK1 05/09/2026–15/01/2027, HK2 16/01/2027–31/05/2027
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường', status: 'transferred_out' });
    await createTestStudent(app, cls.id, { fullName: 'Phạm Thị Dung' });
    await createTestStudent(app, cls.id, { fullName: 'Lê Thị Anh' });
    const url = `/api/classes/${cls.id}/attendance`;
    const mark = (date: string, studentId: number, kind: 'co_phep' | 'khong_phep', session = 'sang') =>
      request(url, jsonInit('PUT', { date, entries: [{ studentId, session, kind }] }));
    await mark('2026-10-01', an.id, 'co_phep');
    await mark('2026-10-02', an.id, 'khong_phep');
    await mark('2026-11-03', an.id, 'co_phep');
    await mark('2027-02-10', an.id, 'khong_phep');
    await mark('2026-10-01', binh.id, 'khong_phep');
    await mark('2026-10-01', cuong.id, 'khong_phep');
    await mark('2026-10-02', cuong.id, 'khong_phep');

    const res = await request(`${url}/summary`);
    expect(res.status).toBe(200);
    const rows = await json<AttendanceSummaryRow[]>(res);
    expect(rows.map((r) => [r.studentName, r.total, r.excused, r.unexcused, r.remainingTo45, r.bySemester])).toEqual([
      ['Nguyễn Văn An', 4, 2, 2, 41, { '1': 3, '2': 1 }],
      ['Trần Thị Bình', 1, 0, 1, 44, { '1': 1, '2': 0 }],
      ['Lê Thị Anh', 0, 0, 0, 45, { '1': 0, '2': 0 }],
      ['Phạm Thị Dung', 0, 0, 0, 45, { '1': 0, '2': 0 }],
    ]);
    expect(rows.find((r) => r.studentId === cuong.id)).toBeUndefined();

    // ghi cả sáng lẫn chiều cùng ngày → 2 buổi (trường học 1 buổi/ngày chỉ nên ghi 1 session)
    await mark('2026-10-01', binh.id, 'co_phep', 'chieu');
    const rows2 = await json<AttendanceSummaryRow[]>(await request(`${url}/summary`));
    expect(rows2.find((r) => r.studentId === binh.id)).toMatchObject({ total: 2, excused: 1, unexcused: 1, remainingTo45: 43 });

    // from/to: chỉ HK2
    const hk2 = await json<AttendanceSummaryRow[]>(await request(`${url}/summary?from=${cls.hk2Start}&to=${cls.hk2End}`));
    expect(hk2[0]).toMatchObject({ studentName: 'Nguyễn Văn An', total: 1, excused: 0, unexcused: 1, bySemester: { '1': 0, '2': 1 }, remainingTo45: 44 });
    expect(hk2.slice(1).every((r) => r.total === 0)).toBe(true);
    // ngoài năm học không tính
    await mark('2026-08-01', binh.id, 'khong_phep');
    expect((await json<AttendanceSummaryRow[]>(await request(`${url}/summary`))).find((r) => r.studentId === binh.id)?.total).toBe(2);

    // ngưỡng 45 lấy từ cài đặt alertThresholds.absenceLimit; không âm
    expect((await request('/api/settings', jsonInit('PUT', { alertThresholds: { absenceLimit: 5 } }))).status).toBe(200);
    const rows3 = await json<AttendanceSummaryRow[]>(await request(`${url}/summary`));
    expect(rows3.map((r) => r.remainingTo45)).toEqual([1, 3, 5, 5]);
    await request('/api/settings', jsonInit('PUT', { alertThresholds: { absenceLimit: 3 } }));
    expect((await json<AttendanceSummaryRow[]>(await request(`${url}/summary`)))[0]?.remainingTo45).toBe(0);

    expect((await request(`${url}/summary?from=2027-01-01&to=2026-12-31`)).status).toBe(400);
    expect((await request(`${url}/summary?to=x`)).status).toBe(400);
    expect((await request('/api/classes/9999/attendance/summary')).status).toBe(404);
  });
});
