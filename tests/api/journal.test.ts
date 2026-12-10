import { describe, expect, it } from 'vitest';
import type { JournalWeekSummary } from '../../src/server/services/journal';
import { todayVN } from '../../src/server/lib/util';
import { addDays, weekRange } from '../../src/shared/dates';
import type { JournalEntry } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /journal', () => {
  it('CRUD: weekStart tự tính cho nhật ký tuần; lọc kind/from/to; mới nhất trước; cập nhật; xoá; validate', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const url = `/api/classes/${cls.id}/journal`;

    const r1 = await request(url, jsonInit('POST', { kind: 'tuan', date: '2026-10-21', title: 'Tuần 7', content: 'Nề nếp tốt', planNext: 'Ôn tập' }));
    expect(r1.status).toBe(201);
    const e1 = await json<JournalEntry>(r1);
    expect(e1).toMatchObject({ classId: cls.id, kind: 'tuan', date: '2026-10-21', weekStart: '2026-10-19', title: 'Tuần 7', content: 'Nề nếp tốt', planNext: 'Ôn tập', attendees: [] });
    expect(e1.createdAt).toBeTruthy();

    // weekStart gửi lên được chuẩn hoá về thứ Hai đầu tuần
    const e2 = await json<JournalEntry>(await request(url, jsonInit('POST', { kind: 'tuan', date: '2026-10-14', weekStart: '2026-10-15' })));
    expect(e2.weekStart).toBe('2026-10-12');
    // loại khác: weekStart null, attendees là danh sách tên
    const e3 = await json<JournalEntry>(
      await request(url, jsonInit('POST', { kind: 'hop_phu_huynh', date: '2026-09-12', title: 'Họp PH', attendees: ['Nguyễn Văn A', 'Trần Thị B'] })),
    );
    expect(e3).toMatchObject({ kind: 'hop_phu_huynh', weekStart: null, attendees: ['Nguyễn Văn A', 'Trần Thị B'] });
    // ghi chú cùng ngày với e1 → id lớn hơn đứng trước
    const e4 = await json<JournalEntry>(await request(url, jsonInit('POST', { kind: 'ghi_chu', date: '2026-10-21', title: 'Ghi chú' })));
    await request(`/api/classes/${other.id}/journal`, jsonInit('POST', { kind: 'tuan', date: '2026-10-21', title: 'Lớp khác' }));

    const all = await json<JournalEntry[]>(await request(url));
    expect(all.map((e) => e.id)).toEqual([e4.id, e1.id, e2.id, e3.id]);
    expect((await json<JournalEntry[]>(await request(`${url}?kind=tuan`))).map((e) => e.id)).toEqual([e1.id, e2.id]);
    expect((await json<JournalEntry[]>(await request(`${url}?from=2026-10-01&to=2026-10-15`))).map((e) => e.id)).toEqual([e2.id]);
    expect((await json<JournalEntry[]>(await request(`${url}?from=2026-10-21`))).map((e) => e.id)).toEqual([e4.id, e1.id]);
    expect((await request(`${url}?kind=x`)).status).toBe(400);
    expect((await request(`${url}?from=2026-10-15&to=2026-10-01`)).status).toBe(400);
    expect((await request(`${url}?from=abc`)).status).toBe(400);

    // cập nhật từng phần: đổi date mà không gửi weekStart → tính lại; nội dung khác giữ nguyên
    const u1 = await json<JournalEntry>(await request(`/api/journal/${e1.id}`, jsonInit('PUT', { title: 'Tuần 8', date: '2026-10-28' })));
    expect(u1).toMatchObject({ id: e1.id, title: 'Tuần 8', date: '2026-10-28', weekStart: '2026-10-26', content: 'Nề nếp tốt', planNext: 'Ôn tập' });
    // chỉ đổi nội dung → giữ weekStart
    const u2 = await json<JournalEntry>(await request(`/api/journal/${e1.id}`, jsonInit('PUT', { content: 'Sửa' })));
    expect(u2).toMatchObject({ weekStart: '2026-10-26', content: 'Sửa' });
    // gửi weekStart tường minh → chuẩn hoá
    const u3 = await json<JournalEntry>(await request(`/api/journal/${e1.id}`, jsonInit('PUT', { weekStart: '2026-10-30' })));
    expect(u3.weekStart).toBe('2026-10-26');
    // đổi kind sang ghi chú → weekStart giữ; đổi lại tuan với weekStart null → tính từ date
    const u4 = await json<JournalEntry>(await request(`/api/journal/${e1.id}`, jsonInit('PUT', { kind: 'tuan', weekStart: null, date: '2026-11-04' })));
    expect(u4).toMatchObject({ kind: 'tuan', date: '2026-11-04', weekStart: '2026-11-02' });
    expect(u4.updatedAt >= e1.updatedAt).toBe(true);

    expect(await json(await request(`/api/journal/${e4.id}`, { method: 'DELETE' }))).toEqual({ ok: true, id: e4.id });
    expect((await request(`/api/journal/${e4.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request(`/api/journal/${e4.id}`, jsonInit('PUT', { title: 'x' }))).status).toBe(404);
    expect((await json<JournalEntry[]>(await request(url))).map((e) => e.id)).toEqual([e1.id, e2.id, e3.id]);

    expect((await request(url, jsonInit('POST', { date: '21/10/2026' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { date: '2026-10-21', kind: 'khac' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', {}))).status).toBe(400);
    expect((await request('/api/classes/9999/journal')).status).toBe(404);
    expect((await request('/api/classes/9999/journal', jsonInit('POST', { date: '2026-10-21' }))).status).toBe(404);
  });

  it('week-summary: vi phạm (top 5), buổi nghỉ (học sinh nghỉ), khen thưởng, xếp loại tiết trong tuần; weekStart chuẩn hoá; mặc định tuần hiện tại', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const base = `/api/classes/${cls.id}`;

    const violation = (classId: number, studentId: number, date: string, title: string, points: number) =>
      request(`/api/classes/${classId}/violations`, jsonInit('POST', { studentId, date, title, points }));
    expect((await violation(cls.id, an.id, '2026-10-19', 'Đi muộn', 2)).status).toBe(201);
    await violation(cls.id, an.id, '2026-10-21', 'Không làm bài', 3);
    await violation(cls.id, binh.id, '2026-10-20', 'Đánh nhau', 6);
    await violation(cls.id, binh.id, '2026-10-26', 'Ngoài tuần', 10); // tuần sau
    await violation(cls.id, cuong.id, '2026-10-18', 'Ngoài tuần', 10); // Chủ nhật tuần trước
    await violation(other.id, foreign.id, '2026-10-20', 'Lớp khác', 10);

    const mark = (classId: number, date: string, studentId: number, kind: 'co_phep' | 'khong_phep', session = 'sang') =>
      request(`/api/classes/${classId}/attendance`, jsonInit('PUT', { date, entries: [{ studentId, session, kind }] }));
    await mark(cls.id, '2026-10-19', an.id, 'khong_phep');
    await mark(cls.id, '2026-10-20', an.id, 'co_phep');
    await mark(cls.id, '2026-10-22', cuong.id, 'co_phep');
    await mark(cls.id, '2026-10-25', binh.id, 'co_phep'); // Chủ nhật cuối tuần vẫn thuộc tuần
    await mark(cls.id, '2026-10-26', binh.id, 'khong_phep'); // tuần sau
    await mark(other.id, '2026-10-20', foreign.id, 'khong_phep');

    expect((await request(`${base}/commendations`, jsonInit('POST', { studentId: binh.id, date: '2026-10-23', title: 'Điểm 10 Toán' }))).status).toBe(201);
    await request(`${base}/commendations`, jsonInit('POST', { studentId: binh.id, date: '2026-10-26', title: 'Ngoài tuần' }));

    expect(
      (
        await request(
          `${base}/lesson-logs`,
          jsonInit('PUT', {
            entries: [
              { date: '2026-10-19', period: 1, subjectName: 'Toán', rating: 'tot' },
              { date: '2026-10-19', period: 2, subjectName: 'Văn', rating: 'kha' },
              { date: '2026-10-20', period: 1, subjectName: 'Toán', rating: 'tot' },
              { date: '2026-10-20', period: 3, subjectName: 'Anh', rating: 'yeu' },
              { date: '2026-10-20', period: 4, subjectName: 'Sử', rating: null },
              { date: '2026-10-26', period: 1, subjectName: 'Toán', rating: 'tot' },
            ],
          }),
        )
      ).status,
    ).toBe(200);

    // weekStart là thứ Tư → chuẩn hoá về thứ Hai 19/10
    const res = await request(`${base}/journal/week-summary?weekStart=2026-10-21`);
    expect(res.status).toBe(200);
    const s = await json<JournalWeekSummary>(res);
    expect(s).toEqual({
      weekStart: '2026-10-19',
      weekEnd: '2026-10-25',
      violations: 3,
      absences: 4,
      commendations: 1,
      lessonRatings: { tot: 2, kha: 1, trung_binh: 0, yeu: 1 },
      topViolations: [
        { studentId: binh.id, studentName: 'Trần Thị Bình', count: 1, points: 6 },
        { studentId: an.id, studentName: 'Nguyễn Văn An', count: 2, points: 5 },
      ],
      absentStudents: [
        { studentId: an.id, studentName: 'Nguyễn Văn An', count: 2, unexcused: 1 },
        { studentId: binh.id, studentName: 'Trần Thị Bình', count: 1, unexcused: 0 },
        { studentId: cuong.id, studentName: 'Lê Văn Cường', count: 1, unexcused: 0 },
      ],
    });

    // tuần không có dữ liệu
    const empty = await json<JournalWeekSummary>(await request(`${base}/journal/week-summary?weekStart=2026-09-07`));
    expect(empty).toMatchObject({ weekStart: '2026-09-07', weekEnd: '2026-09-13', violations: 0, absences: 0, commendations: 0, topViolations: [], absentStudents: [] });

    // top 5: thêm 5 học sinh vi phạm 1 điểm → chỉ 5 người, điểm cao trước
    for (let i = 0; i < 5; i++) {
      const st = await createTestStudent(app, cls.id, { fullName: `Học Sinh ${i}` });
      await violation(cls.id, st.id, '2026-10-22', 'Nói chuyện', 1);
    }
    const top = await json<JournalWeekSummary>(await request(`${base}/journal/week-summary?weekStart=2026-10-19`));
    expect(top.violations).toBe(8);
    expect(top.topViolations).toHaveLength(5);
    expect(top.topViolations.slice(0, 2).map((t) => t.studentId)).toEqual([binh.id, an.id]);

    // mặc định: tuần hiện tại (giờ VN, thứ Hai đầu tuần)
    const week = weekRange(todayVN(new Date()), 1);
    await violation(cls.id, an.id, week.from, 'Tuần này', 4);
    const cur = await json<JournalWeekSummary>(await request(`${base}/journal/week-summary`));
    expect(cur.weekStart).toBe(week.from);
    expect(cur.weekEnd).toBe(addDays(week.from, 6));
    expect(cur.violations).toBe(1);

    // weekStartsOn = 0 (Chủ nhật) theo cài đặt thi đua
    expect((await request('/api/settings', jsonInit('PUT', { thiDua: { weekStartsOn: 0 } }))).status).toBe(200);
    const sun = await json<JournalWeekSummary>(await request(`${base}/journal/week-summary?weekStart=2026-10-21`));
    expect(sun).toMatchObject({ weekStart: '2026-10-18', weekEnd: '2026-10-24', violations: 9, absences: 3 });

    expect((await request(`${base}/journal/week-summary?weekStart=x`)).status).toBe(400);
    expect((await json<ApiErrorBody>(await request('/api/classes/9999/journal/week-summary'))).error.code).toBe('not_found');
  });
});
