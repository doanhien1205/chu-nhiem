import { describe, expect, it } from 'vitest';
import { lessonLogs } from '../../src/server/db/schema';
import type { LessonSummary } from '../../src/server/services/lessons';
import { todayVN } from '../../src/server/lib/util';
import { weekRange } from '../../src/shared/dates';
import type { LessonLog, Subject } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

async function subjectsOf(request: (p: string) => Promise<Response>, classId: number): Promise<{ toan: Subject; van: Subject }> {
  const list = await json<Subject[]>(await request(`/api/classes/${classId}/subjects`));
  const toan = list.find((s) => s.code === 'TOAN')!;
  const van = list.find((s) => s.code === 'VAN')!;
  expect(toan && van).toBeTruthy();
  return { toan, van };
}

describe('API /lesson-logs', () => {
  it('PUT: upsert theo (ngày, tiết), remove xoá, tự điền tên môn/GV; GET sắp ngày rồi tiết, mặc định tuần hiện tại; DELETE; validate', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const { toan } = await subjectsOf(request, cls.id);
    await request(`/api/subjects/${toan.id}`, jsonInit('PUT', { teacherName: 'Thầy Minh' }));
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const { toan: toanOther } = await subjectsOf(request, other.id);
    const url = `/api/classes/${cls.id}/lesson-logs`;
    const put = (entries: unknown[]) => request(url, jsonInit('PUT', { entries }));
    const rowCount = () => ctx.db.select().from(lessonLogs).all().length;

    const r1 = await put([
      { date: '2026-10-20', period: 2, subjectId: toan.id, content: 'Bài 5', rating: 'tot' },
      { date: '2026-10-19', period: 1, subjectName: 'Chào cờ', teacherName: 'Cô Giáo', rating: 'kha', absentStudentIds: [an.id, an.id, binh.id] },
      { date: '2026-10-19', period: 3, subjectId: toan.id, subjectName: 'Toán (ôn)', teacherName: 'GV khác' },
    ]);
    expect(r1.status).toBe(200);
    const logs1 = await json<LessonLog[]>(r1);
    expect(logs1.map((l) => [l.date, l.period, l.subjectId, l.subjectName, l.teacherName, l.rating, l.absentStudentIds])).toEqual([
      ['2026-10-19', 1, null, 'Chào cờ', 'Cô Giáo', 'kha', [an.id, binh.id]],
      ['2026-10-19', 3, toan.id, 'Toán (ôn)', 'GV khác', null, []],
      ['2026-10-20', 2, toan.id, 'Toán', 'Thầy Minh', 'tot', []],
    ]);
    expect(logs1.every((l) => l.classId === cls.id && l.createdAt && l.updatedAt)).toBe(true);
    const id20 = logs1[2]!.id;

    // ghi lại cùng (ngày, tiết) → cập nhật tại chỗ (giữ id); chỉ trả tiết trong khoảng ngày của các mục gửi lên
    const logs2 = await json<LessonLog[]>(await put([{ date: '2026-10-20', period: 2, subjectId: toan.id, content: 'Bài 6', rating: 'kha', note: 'Ồn' }]));
    expect(logs2).toHaveLength(1);
    expect(logs2[0]).toMatchObject({ id: id20, content: 'Bài 6', rating: 'kha', note: 'Ồn' });
    expect(rowCount()).toBe(3);
    // trùng (ngày, tiết) trong cùng lô → mục sau thắng
    const logs3 = await json<LessonLog[]>(
      await put([
        { date: '2026-10-21', period: 1, subjectName: 'A' },
        { date: '2026-10-21', period: 1, subjectName: 'B' },
      ]),
    );
    expect(logs3.map((l) => l.subjectName)).toEqual(['B']);
    expect(rowCount()).toBe(4);

    // remove
    const logs4 = await json<LessonLog[]>(await put([{ date: '2026-10-19', period: 1, remove: true }]));
    expect(logs4.map((l) => l.period)).toEqual([3]);
    expect(rowCount()).toBe(3);
    expect((await put([{ date: '2026-10-19', period: 9, remove: true }])).status).toBe(200); // xoá tiết không có: không lỗi
    // mục xoá không bị kiểm tra môn/học sinh
    expect((await put([{ date: '2026-10-19', period: 9, subjectId: toanOther.id, absentStudentIds: [foreign.id], remove: true }])).status).toBe(200);

    // validate: môn lớp khác, học sinh lớp khác → 400 và không ghi gì (transaction)
    const bad1 = await put([{ date: '2026-10-22', period: 1, subjectName: 'x' }, { date: '2026-10-22', period: 2, subjectId: toanOther.id }]);
    expect(bad1.status).toBe(400);
    expect((await json<ApiErrorBody>(bad1)).error.details).toEqual({ subjectIds: [toanOther.id] });
    const bad2 = await put([{ date: '2026-10-22', period: 1, absentStudentIds: [an.id, foreign.id] }]);
    expect(bad2.status).toBe(400);
    expect((await json<ApiErrorBody>(bad2)).error.details).toEqual({ studentIds: [foreign.id] });
    expect(rowCount()).toBe(3);
    expect((await put([{ date: '2026-10-22', period: 13 }])).status).toBe(400);
    expect((await put([{ date: '2026-10-22', period: 1, rating: 'xuat_sac' }])).status).toBe(400);
    expect((await put([{ date: '22/10/2026', period: 1 }])).status).toBe(400);
    expect((await put([])).status).toBe(400);
    expect((await request(url, jsonInit('PUT', {}))).status).toBe(400);
    expect((await request('/api/classes/9999/lesson-logs', jsonInit('PUT', { entries: [{ date: '2026-10-22', period: 1 }] }))).status).toBe(404);

    // GET theo khoảng; sắp ngày rồi tiết
    await put([{ date: '2026-10-20', period: 1, subjectName: 'Sớm' }]);
    const week = await json<LessonLog[]>(await request(`${url}?from=2026-10-19&to=2026-10-25`));
    expect(week.map((l) => [l.date, l.period])).toEqual([
      ['2026-10-19', 3],
      ['2026-10-20', 1],
      ['2026-10-20', 2],
      ['2026-10-21', 1],
    ]);
    expect((await json<LessonLog[]>(await request(`${url}?from=2026-10-20&to=2026-10-20`))).map((l) => l.period)).toEqual([1, 2]);
    // chỉ from → tuần chứa from; chỉ to → tuần chứa to
    expect((await json<LessonLog[]>(await request(`${url}?from=2026-10-20`))).map((l) => [l.date, l.period])).toEqual([
      ['2026-10-20', 1],
      ['2026-10-20', 2],
      ['2026-10-21', 1],
    ]);
    expect((await json<LessonLog[]>(await request(`${url}?to=2026-10-19`))).map((l) => l.date)).toEqual(['2026-10-19']);
    // mặc định tuần hiện tại (giờ VN)
    const cur = weekRange(todayVN(new Date()), 1);
    await put([{ date: cur.from, period: 1, subjectName: 'Tuần này' }]);
    const def = await json<LessonLog[]>(await request(url));
    expect(def.map((l) => l.subjectName)).toEqual(['Tuần này']);
    expect((await request(`${url}?from=2026-10-25&to=2026-10-19`)).status).toBe(400);
    expect((await request(`${url}?from=x`)).status).toBe(400);
    expect((await request('/api/classes/9999/lesson-logs')).status).toBe(404);
    // lớp khác không thấy
    expect(await json<LessonLog[]>(await request(`/api/classes/${other.id}/lesson-logs?from=2026-10-19&to=2026-10-25`))).toEqual([]);

    // DELETE
    expect(await json(await request(`/api/lesson-logs/${id20}`, { method: 'DELETE' }))).toEqual({ ok: true, id: id20 });
    expect((await request(`/api/lesson-logs/${id20}`, { method: 'DELETE' })).status).toBe(404);
    expect((await json<LessonLog[]>(await request(`${url}?from=2026-10-20&to=2026-10-20`))).map((l) => l.period)).toEqual([1]);
  });

  it('summary: byRating, byDay (total kể cả chưa xếp loại), bySubject (tổng giảm dần; tiết không rõ môn gộp riêng)', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const { toan, van } = await subjectsOf(request, cls.id);
    const url = `/api/classes/${cls.id}/lesson-logs`;
    await request(
      url,
      jsonInit('PUT', {
        entries: [
          { date: '2026-10-19', period: 1, subjectId: toan.id, rating: 'tot' },
          { date: '2026-10-19', period: 2, subjectId: toan.id, rating: 'kha' },
          { date: '2026-10-19', period: 3, rating: null },
          { date: '2026-10-20', period: 1, subjectId: van.id, rating: 'yeu' },
          { date: '2026-10-20', period: 2, subjectId: toan.id, rating: 'trung_binh' },
          { date: '2026-10-20', period: 3, subjectId: van.id, rating: 'tot' },
          { date: '2026-10-26', period: 1, subjectId: toan.id, rating: 'tot' }, // ngoài khoảng
        ],
      }),
    );
    const res = await request(`${url}/summary?from=2026-10-19&to=2026-10-25`);
    expect(res.status).toBe(200);
    expect(await json<LessonSummary>(res)).toEqual({
      from: '2026-10-19',
      to: '2026-10-25',
      byRating: { tot: 2, kha: 1, trung_binh: 1, yeu: 1 },
      byDay: [
        { date: '2026-10-19', tot: 1, kha: 1, trung_binh: 0, yeu: 0, total: 3 },
        { date: '2026-10-20', tot: 1, kha: 0, trung_binh: 1, yeu: 1, total: 3 },
      ],
      bySubject: [
        { subjectName: toan.name, tot: 1, kha: 1, trung_binh: 1, yeu: 0, total: 3 },
        { subjectName: van.name, tot: 1, kha: 0, trung_binh: 0, yeu: 1, total: 2 },
        { subjectName: '(Chưa rõ môn)', tot: 0, kha: 0, trung_binh: 0, yeu: 0, total: 1 },
      ],
    });
    const empty = await json<LessonSummary>(await request(`${url}/summary?from=2026-09-07&to=2026-09-13`));
    expect(empty).toEqual({ from: '2026-09-07', to: '2026-09-13', byRating: { tot: 0, kha: 0, trung_binh: 0, yeu: 0 }, byDay: [], bySubject: [] });
    // mặc định tuần hiện tại
    const cur = weekRange(todayVN(new Date()), 1);
    expect(await json<LessonSummary>(await request(`${url}/summary`))).toMatchObject({ from: cur.from, to: cur.to });
    expect((await request(`${url}/summary?from=2026-10-25&to=2026-10-19`)).status).toBe(400);
    expect((await request('/api/classes/9999/lesson-logs/summary')).status).toBe(404);
  });
});
