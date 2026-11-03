import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { activityLog, attendance } from '../../src/server/db/schema';
import type { AttendanceRecord, LeaveRequest } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /leave-requests', () => {
  it('POST (GVCN ghi nhận, duyệt luôn): tạo chuyên cần co_phep thứ 2–7 theo sessions, ghi đè bản ghi cũ; approve=false chỉ tạo đơn; GET lọc; validate', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình', guardians: [{ name: 'Mẹ Bình', relation: 'me', phone: '0912345678' }] });
    const binhGuardian = binh.guardians[0]!;
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/leave-requests`;
    const attendanceOf = (studentId: number) =>
      ctx.db
        .select()
        .from(attendance)
        .where(eq(attendance.studentId, studentId))
        .all()
        .sort((a, b) => a.date.localeCompare(b.date) || b.session.localeCompare(a.session));

    // 3 ngày thứ 2–4, cả ngày → 6 bản ghi
    const r1 = await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-21', sessions: 'ca_ngay', reason: 'Ốm' }));
    expect(r1.status).toBe(201);
    const l1 = await json<LeaveRequest>(r1);
    expect(l1).toMatchObject({
      studentId: an.id,
      studentName: 'Nguyễn Văn An',
      guardianId: null,
      guardianName: null,
      fromDate: '2026-10-19',
      toDate: '2026-10-21',
      sessions: 'ca_ngay',
      reason: 'Ốm',
      status: 'da_duyet',
      source: 'gvcn',
      teacherNote: '',
    });
    expect(l1.decidedAt).toBeTruthy();
    expect(l1.createdAt).toBeTruthy();
    const anAtt = attendanceOf(an.id);
    expect(anAtt.map((a) => [a.date, a.session, a.kind, a.reason])).toEqual([
      ['2026-10-19', 'sang', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
      ['2026-10-19', 'chieu', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
      ['2026-10-20', 'sang', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
      ['2026-10-20', 'chieu', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
      ['2026-10-21', 'sang', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
      ['2026-10-21', 'chieu', 'co_phep', `Đơn xin phép #${l1.id}: Ốm`],
    ]);

    // thứ 7 → thứ 2 (bỏ Chủ nhật), chỉ buổi sáng → 2 bản ghi; kèm phụ huynh
    const l2 = await json<LeaveRequest>(
      await request(url, jsonInit('POST', { studentId: binh.id, guardianId: binhGuardian.id, fromDate: '2026-10-24', toDate: '2026-10-26', sessions: 'sang', reason: 'Về quê', teacherNote: 'OK' })),
    );
    expect(l2).toMatchObject({ guardianId: binhGuardian.id, guardianName: 'Mẹ Bình', teacherNote: 'OK', status: 'da_duyet' });
    expect(attendanceOf(binh.id).map((a) => [a.date, a.session])).toEqual([
      ['2026-10-24', 'sang'],
      ['2026-10-26', 'sang'],
    ]);

    // bản ghi khong_phep đã có cùng (học sinh, ngày, buổi) → ghi đè thành co_phep với lý do của đơn (giữ id)
    await request(`/api/classes/${cls.id}/attendance`, jsonInit('PUT', { date: '2026-10-22', entries: [{ studentId: an.id, session: 'sang', kind: 'khong_phep', reason: 'Bỏ học' }] }));
    const existingId = attendanceOf(an.id).find((a) => a.date === '2026-10-22')!.id;
    const l3 = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-22', toDate: '2026-10-22', sessions: 'sang', reason: 'Đi khám' })));
    const overwritten = attendanceOf(an.id).find((a) => a.date === '2026-10-22')!;
    expect(overwritten).toMatchObject({ id: existingId, kind: 'co_phep', reason: `Đơn xin phép #${l3.id}: Đi khám` });
    expect(attendanceOf(an.id)).toHaveLength(7);

    // approve=false → chờ duyệt, không tạo chuyên cần
    const l4 = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-11-02', toDate: '2026-11-03', approve: false, reason: 'Việc gia đình' })));
    expect(l4).toMatchObject({ status: 'cho_duyet', decidedAt: null, sessions: 'ca_ngay' });
    expect(attendanceOf(an.id)).toHaveLength(7);
    // lớp khác không lẫn
    await request(`/api/classes/${other.id}/leave-requests`, jsonInit('POST', { studentId: foreign.id, fromDate: '2026-10-19', toDate: '2026-10-19', reason: 'x' }));

    // GET: mới nhất trước; lọc status; from/to lọc đơn giao với khoảng
    const list = await json<LeaveRequest[]>(await request(url));
    expect(list.map((l) => l.id)).toEqual([l4.id, l3.id, l2.id, l1.id]);
    expect(list.every((l) => l.studentName)).toBe(true);
    expect((await json<LeaveRequest[]>(await request(`${url}?status=cho_duyet`))).map((l) => l.id)).toEqual([l4.id]);
    expect((await json<LeaveRequest[]>(await request(`${url}?status=da_duyet`))).map((l) => l.id)).toEqual([l3.id, l2.id, l1.id]);
    expect((await json<LeaveRequest[]>(await request(`${url}?from=2026-10-24&to=2026-10-25`))).map((l) => l.id)).toEqual([l2.id]);
    expect((await json<LeaveRequest[]>(await request(`${url}?from=2026-10-21`))).map((l) => l.id)).toEqual([l4.id, l3.id, l2.id, l1.id]);
    expect((await json<LeaveRequest[]>(await request(`${url}?to=2026-10-21`))).map((l) => l.id)).toEqual([l1.id]);
    expect((await json<LeaveRequest[]>(await request(`${url}?from=2026-10-27&to=2026-10-31`)))).toEqual([]);
    expect((await request(`${url}?status=x`)).status).toBe(400);
    expect((await request(`${url}?from=2026-10-25&to=2026-10-24`)).status).toBe(400);
    expect((await request(`${url}?from=x`)).status).toBe(400);

    // validate
    const bad1 = await request(url, jsonInit('POST', { studentId: foreign.id, fromDate: '2026-10-19', toDate: '2026-10-19', reason: 'x' }));
    expect(bad1.status).toBe(400);
    expect((await json<ApiErrorBody>(bad1)).error.details).toEqual({ studentIds: [foreign.id] });
    expect((await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-20', toDate: '2026-10-19', reason: 'x' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-01-01', toDate: '2026-12-31', reason: 'x' }))).status).toBe(400); // quá dài
    expect((await request(url, jsonInit('POST', { studentId: an.id, guardianId: binhGuardian.id, fromDate: '2026-10-19', toDate: '2026-10-19', reason: 'x' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-19' }))).status).toBe(400); // thiếu lý do
    expect((await request(url, jsonInit('POST', { studentId: an.id, fromDate: '19/10/2026', toDate: '2026-10-19', reason: 'x' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-19', sessions: 'toi', reason: 'x' }))).status).toBe(400);
    expect((await request('/api/classes/9999/leave-requests', jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-19', reason: 'x' }))).status).toBe(404);
    expect((await request('/api/classes/9999/leave-requests')).status).toBe(404);
    expect(attendanceOf(an.id)).toHaveLength(7); // các lỗi không tạo gì thêm
  });

  it('decide: da_duyet tạo chuyên cần (idempotent), tu_choi không tạo và gỡ chuyên cần của đơn đã duyệt; activity_log; validate', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const url = `/api/classes/${cls.id}/leave-requests`;
    const count = () => ctx.db.select().from(attendance).where(eq(attendance.studentId, an.id)).all().length;

    const l = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-20', reason: 'Ốm', approve: false })));
    expect(count()).toBe(0);

    const d1 = await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', { status: 'tu_choi', teacherNote: 'Thiếu giấy khám' }));
    expect(d1.status).toBe(200);
    const r1 = await json<LeaveRequest>(d1);
    expect(r1).toMatchObject({ id: l.id, status: 'tu_choi', teacherNote: 'Thiếu giấy khám', studentName: 'Nguyễn Văn An' });
    expect(r1.decidedAt).toBeTruthy();
    expect(count()).toBe(0);

    const r2 = await json<LeaveRequest>(await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', { status: 'da_duyet' })));
    expect(r2).toMatchObject({ status: 'da_duyet', teacherNote: '' });
    expect(count()).toBe(4);
    // duyệt lại → không nhân đôi
    await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', { status: 'da_duyet', teacherNote: 'Đã duyệt' }));
    expect(count()).toBe(4);
    // bản ghi khác của học sinh (không do đơn) giữ nguyên khi từ chối
    await request(`/api/classes/${cls.id}/attendance`, jsonInit('PUT', { date: '2026-10-21', entries: [{ studentId: an.id, session: 'sang', kind: 'khong_phep' }] }));
    const r3 = await json<LeaveRequest>(await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', { status: 'tu_choi' })));
    expect(r3.status).toBe('tu_choi');
    const left = await json<AttendanceRecord[]>(await request(`/api/classes/${cls.id}/attendance`));
    expect(left.map((a) => [a.date, a.kind])).toEqual([['2026-10-21', 'khong_phep']]);

    const logs = ctx.db
      .select()
      .from(activityLog)
      .where(eq(activityLog.entity, 'leave-requests'))
      .all()
      .map((x) => [x.action, x.summary, x.studentId, x.classId]);
    expect(logs).toEqual([
      ['create', 'Ghi nhận đơn xin phép của Nguyễn Văn An (19/10–20/10)', an.id, cls.id],
      ['reject', 'Từ chối đơn xin phép của Nguyễn Văn An (19/10–20/10)', an.id, cls.id],
      ['approve', 'Duyệt đơn xin phép của Nguyễn Văn An (19/10–20/10)', an.id, cls.id],
      ['approve', 'Duyệt đơn xin phép của Nguyễn Văn An (19/10–20/10)', an.id, cls.id],
      ['reject', 'Từ chối đơn xin phép của Nguyễn Văn An (19/10–20/10)', an.id, cls.id],
    ]);

    expect((await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', { status: 'cho_duyet' }))).status).toBe(400);
    expect((await request(`/api/leave-requests/${l.id}/decide`, jsonInit('POST', {}))).status).toBe(400);
    expect((await request('/api/leave-requests/9999/decide', jsonInit('POST', { status: 'da_duyet' }))).status).toBe(404);
  });

  it('DELETE: đơn đã duyệt → xoá chuyên cần do đơn sinh ra, giữ bản ghi khác; đơn chờ duyệt → không xoá gì', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const url = `/api/classes/${cls.id}/leave-requests`;
    const attUrl = `/api/classes/${cls.id}/attendance`;
    await request(attUrl, jsonInit('PUT', { date: '2026-10-19', entries: [{ studentId: an.id, session: 'chieu', kind: 'khong_phep', reason: 'Khác' }] }));
    await request(attUrl, jsonInit('PUT', { date: '2026-10-21', entries: [{ studentId: an.id, session: 'sang', kind: 'co_phep', reason: 'Ốm' }] }));

    const l1 = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-19', toDate: '2026-10-20', sessions: 'sang', reason: 'Ốm' })));
    const l2 = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-26', toDate: '2026-10-26', reason: 'x', approve: false })));
    expect((await json<AttendanceRecord[]>(await request(attUrl))).length).toBe(4);
    // đơn #1 có id 1 chữ số: xoá đơn #1 không được xoá bản ghi của đơn #1x (tiền tố có dấu ':')
    const decoy = await json<LeaveRequest>(await request(url, jsonInit('POST', { studentId: an.id, fromDate: '2026-10-27', toDate: '2026-10-27', sessions: 'sang', reason: 'y' })));

    const del = await request(`/api/leave-requests/${l1.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toEqual({ ok: true, id: l1.id, removedAttendance: 2 });
    const left = await json<AttendanceRecord[]>(await request(attUrl));
    expect(left.map((a) => [a.date, a.session, a.kind, a.reason])).toEqual([
      ['2026-10-19', 'chieu', 'khong_phep', 'Khác'],
      ['2026-10-21', 'sang', 'co_phep', 'Ốm'],
      ['2026-10-27', 'sang', 'co_phep', `Đơn xin phép #${decoy.id}: y`],
    ]);
    expect((await json<LeaveRequest[]>(await request(url))).map((l) => l.id)).toEqual([decoy.id, l2.id]);

    expect(await json(await request(`/api/leave-requests/${l2.id}`, { method: 'DELETE' }))).toEqual({ ok: true, id: l2.id, removedAttendance: 0 });
    expect((await json<AttendanceRecord[]>(await request(attUrl))).length).toBe(3);
    expect((await request(`/api/leave-requests/${l2.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request('/api/leave-requests/abc', { method: 'DELETE' })).status).toBe(404);
  });
});
