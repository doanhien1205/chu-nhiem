import { describe, expect, it } from 'vitest';
import { defaultSubjectsForGrade } from '../../src/shared/constants';
import { scoreRecords } from '../../src/server/db/schema';
import type { Subject } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /subjects', () => {
  it('GET /classes/:classId/subjects – bộ môn mặc định theo sortOrder, 404 lớp lạ', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const res = await request(`/api/classes/${cls.id}/subjects`);
    expect(res.status).toBe(200);
    const list = await json<Subject[]>(res);
    expect(list.length).toBe(defaultSubjectsForGrade(7).length);
    expect(list[0]).toMatchObject({ code: 'VAN', name: 'Ngữ văn', shortName: 'Văn', kind: 'score', periodsPerYear: 140, txCount: 4, groupCode: null, isActive: true, classId: cls.id });
    expect(list.map((s) => s.sortOrder)).toEqual(list.map((_, i) => i + 1));
    expect((await request('/api/classes/9999/subjects')).status).toBe(404);
  });

  it('POST /classes/:classId/subjects – txCount suy từ kind/periodsPerYear, mã viết hoa, trùng mã → 409', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app, { withDefaults: false });
    const r1 = await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'nn2', name: 'Ngoại ngữ 2', kind: 'score', periodsPerYear: 70 }));
    expect(r1.status).toBe(201);
    const s1 = await json<Subject>(r1);
    expect(s1.code).toBe('NN2');
    expect(s1.txCount).toBe(3); // 36–70 tiết → 3 ĐĐGtx (TT22 Điều 6)
    expect(s1.sortOrder).toBe(1);
    expect(s1.shortName).toBe('');

    const s2 = await json<Subject>(
      await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'STEM', name: 'STEM', kind: 'comment', periodsPerYear: 140 })),
    );
    expect(s2.txCount).toBe(2); // môn nhận xét luôn 2
    expect(s2.sortOrder).toBe(2);

    const s105 = await json<Subject>(
      await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'TDT', name: 'Tiếng dân tộc', kind: 'score', periodsPerYear: 105 })),
    );
    expect(s105.txCount).toBe(4); // > 70 tiết → 4
    const s35 = await json<Subject>(
      await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'MIN', name: 'Môn 35 tiết', kind: 'score' })),
    );
    expect(s35.periodsPerYear).toBe(35);
    expect(s35.txCount).toBe(2); // ≤ 35 tiết → 2

    const s3 = await json<Subject>(
      await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'X', name: 'X', kind: 'score', periodsPerYear: 35, txCount: 5, sortOrder: 10 })),
    );
    expect(s3.txCount).toBe(5); // txCount gửi lên được giữ nguyên
    expect(s3.sortOrder).toBe(10);

    const dup = await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: 'NN2', name: 'Trùng', kind: 'score' }));
    expect(dup.status).toBe(409);
    expect((await json<ApiErrorBody>(dup)).error.code).toBe('conflict');

    const bad = await request(`/api/classes/${cls.id}/subjects`, jsonInit('POST', { code: '', name: '', kind: 'abc' }));
    expect(bad.status).toBe(400);
    const err = await json<ApiErrorBody>(bad);
    expect(err.error.code).toBe('validation');
    expect((err.error.details as Array<{ path: string }>).map((d) => d.path)).toEqual(expect.arrayContaining(['code', 'name', 'kind']));
    expect((await request('/api/classes/9999/subjects', jsonInit('POST', { code: 'A', name: 'A', kind: 'score' }))).status).toBe(404);
  });

  it('PUT /subjects/:id cập nhật từng phần; đổi mã trùng → 409; 404', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const list = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects`));
    const toan = list.find((s) => s.code === 'TOAN')!;
    const res = await request(`/api/subjects/${toan.id}`, jsonInit('PUT', { teacherName: 'Thầy Toán', txCount: 3, isActive: false }));
    expect(res.status).toBe(200);
    const updated = await json<Subject>(res);
    expect(updated).toMatchObject({ id: toan.id, code: 'TOAN', name: 'Toán', teacherName: 'Thầy Toán', txCount: 3, isActive: false, periodsPerYear: 140 });

    const dup = await request(`/api/subjects/${toan.id}`, jsonInit('PUT', { code: 'van' }));
    expect(dup.status).toBe(409);
    const invalid = await request(`/api/subjects/${toan.id}`, jsonInit('PUT', { txCount: 0 }));
    expect(invalid.status).toBe(400);
    expect((await request('/api/subjects/9999', jsonInit('PUT', { name: 'X' }))).status).toBe(404);
  });

  it('DELETE /subjects/:id: 409 has_scores khi đã có điểm, ?force=1 xoá cả điểm', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    const student = await createTestStudent(app, cls.id);
    const list = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects`));
    const van = list.find((s) => s.code === 'VAN')!;
    const toan = list.find((s) => s.code === 'TOAN')!;
    ctx.db.insert(scoreRecords).values({ studentId: student.id, subjectId: van.id, semester: 1, kind: 'tx', seq: 1, value: 8 }).run();

    const blocked = await request(`/api/subjects/${van.id}`, { method: 'DELETE' });
    expect(blocked.status).toBe(409);
    const err = await json<ApiErrorBody>(blocked);
    expect(err.error.code).toBe('has_scores');
    expect(err.error.details).toEqual({ scores: 1 });

    const forced = await request(`/api/subjects/${van.id}?force=1`, { method: 'DELETE' });
    expect(forced.status).toBe(200);
    expect(await json(forced)).toMatchObject({ ok: true, id: van.id, deletedScores: 1 });
    expect(ctx.db.select().from(scoreRecords).all().length).toBe(0);

    const plain = await request(`/api/subjects/${toan.id}`, { method: 'DELETE' });
    expect(plain.status).toBe(200);
    const after = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects`));
    expect(after.find((s) => s.code === 'VAN' || s.code === 'TOAN')).toBeUndefined();
    expect((await request('/api/subjects/9999', { method: 'DELETE' })).status).toBe(404);
  });

  it('POST apply-defaults: thêm môn còn thiếu, không đụng môn đã có, grade tuỳ chọn', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const list = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects`));
    const van = list.find((s) => s.code === 'VAN')!;
    const toan = list.find((s) => s.code === 'TOAN')!;
    await request(`/api/subjects/${van.id}`, { method: 'DELETE' });
    await request(`/api/subjects/${toan.id}`, jsonInit('PUT', { name: 'Toán (nâng cao)', txCount: 2 }));

    const res = await request(`/api/classes/${cls.id}/subjects/apply-defaults`, { method: 'POST' });
    expect(res.status).toBe(200);
    const after = await json<Subject[]>(res);
    expect(after.length).toBe(defaultSubjectsForGrade(7).length);
    const vanAgain = after.find((s) => s.code === 'VAN')!;
    expect(vanAgain.txCount).toBe(4);
    const maxOther = Math.max(...after.filter((s) => s.code !== 'VAN').map((s) => s.sortOrder));
    expect(vanAgain.sortOrder).toBe(maxOther + 1); // thêm vào cuối (max + 1)
    expect(after.find((s) => s.code === 'TOAN')).toMatchObject({ id: toan.id, name: 'Toán (nâng cao)', txCount: 2 });

    // idempotent
    const again = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects/apply-defaults`, jsonInit('POST', {})));
    expect(again.length).toBe(after.length);

    // lớp trống + grade 8 → Công nghệ 52 tiết → 3 ĐĐGtx
    const empty = await createTestClass(app, { name: '8A', grade: 8, withDefaults: false });
    const g8 = await json<Subject[]>(await request(`/api/classes/${empty.id}/subjects/apply-defaults`, jsonInit('POST', { grade: 8 })));
    expect(g8.length).toBe(defaultSubjectsForGrade(8).length);
    expect(g8.find((s) => s.code === 'CN')).toMatchObject({ periodsPerYear: 52, txCount: 3 });
    expect(g8.find((s) => s.code === 'NT')).toMatchObject({ kind: 'comment', txCount: 2 });

    expect((await request(`/api/classes/${empty.id}/subjects/apply-defaults`, jsonInit('POST', { grade: 5 }))).status).toBe(400);
    expect((await request('/api/classes/9999/subjects/apply-defaults', { method: 'POST' })).status).toBe(404);
  });
});
