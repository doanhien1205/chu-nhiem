import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { DEFAULT_VIOLATION_TYPES, defaultSubjectsForGrade } from '../../src/shared/constants';
import { violationTypes } from '../../src/server/db/schema';
import type { ClassInfo, Student, Subject } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, testClassInput, type ApiErrorBody } from './helpers';

describe('API /classes', () => {
  it('GET /classes/current → 404 no_class khi chưa có lớp', async () => {
    const { request } = makeTestApp();
    const res = await request('/api/classes/current');
    expect(res.status).toBe(404);
    const body = await json<ApiErrorBody>(res);
    expect(body.error.code).toBe('no_class');
    expect(typeof body.error.message).toBe('string');
  });

  it('POST /classes → 400 validation đúng định dạng {error:{code,message,details}}', async () => {
    const { request } = makeTestApp();
    const res = await request('/api/classes', jsonInit('POST', { name: '', grade: 12, schoolYear: '2026' }));
    expect(res.status).toBe(400);
    const body = await json<ApiErrorBody>(res);
    expect(body.error.code).toBe('validation');
    expect(body.error.message).toBe('Dữ liệu không hợp lệ');
    const details = body.error.details as Array<{ path: string; message: string }>;
    expect(Array.isArray(details)).toBe(true);
    const paths = details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'grade', 'schoolYear', 'hk1Start']));
  });

  it('POST /classes → 400 khi mốc học kì sai thứ tự', async () => {
    const { request } = makeTestApp();
    const res = await request(
      '/api/classes',
      jsonInit('POST', testClassInput({ hk1Start: '2026-09-05', hk1End: '2027-01-15', hk2Start: '2027-01-10', hk2End: '2027-05-31' })),
    );
    expect(res.status).toBe(400);
    const body = await json<ApiErrorBody>(res);
    expect(body.error.code).toBe('bad_request');
    expect(body.error.message).toContain('hk2Start');
  });

  it('POST /classes: lớp đầu tiên là lớp hiện tại, sinh bộ môn + danh mục lỗi mặc định', async () => {
    const { app, ctx, request } = makeTestApp();
    const cls = await createTestClass(app);
    expect(cls.id).toBeGreaterThan(0);
    expect(cls.isCurrent).toBe(true);
    expect(cls.name).toBe('7A');
    expect(cls.grade).toBe(7);
    expect(cls.schoolYear).toBe('2026-2027');
    expect(cls.hk1Start).toBe('2026-09-05');
    expect(cls.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const subjectsRes = await request(`/api/classes/${cls.id}/subjects`);
    expect(subjectsRes.status).toBe(200);
    const subjects = await json<Subject[]>(subjectsRes);
    const expected = defaultSubjectsForGrade(7);
    expect(subjects.length).toBe(expected.length);
    expect(subjects.map((s) => s.code)).toEqual(expected.map((s) => s.code));
    const byCode = Object.fromEntries(subjects.map((s) => [s.code, s]));
    expect(byCode.VAN?.txCount).toBe(4); // 140 tiết → 4 ĐĐGtx
    expect(byCode.TOAN?.txCount).toBe(4);
    expect(byCode.ANH?.txCount).toBe(4); // 105 tiết (> 70) → 4
    expect(byCode.GDCD?.txCount).toBe(2); // 35 tiết → 2
    expect(byCode.GDTC?.txCount).toBe(2); // môn nhận xét → 2
    expect(byCode.NT?.txCount).toBe(2);
    expect(byCode.NT?.kind).toBe('comment');
    expect(byCode.GDTC?.kind).toBe('comment');
    expect(byCode.CN?.periodsPerYear).toBe(35); // khối 7
    expect(subjects.every((s, i) => s.sortOrder === i + 1)).toBe(true);

    const vts = ctx.db.select().from(violationTypes).where(eq(violationTypes.classId, cls.id)).all();
    expect(vts.length).toBe(DEFAULT_VIOLATION_TYPES.length);
    expect(vts.map((v) => v.code)).toEqual(DEFAULT_VIOLATION_TYPES.map((v) => v.code));
  });

  it('POST /classes withDefaults=false → không sinh môn', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app, { withDefaults: false });
    const subjects = await json<Subject[]>(await request(`/api/classes/${cls.id}/subjects`));
    expect(subjects).toEqual([]);
  });

  it('GET /classes, GET /classes/:id, GET /classes/current, 404 lớp lạ', async () => {
    const { app, request } = makeTestApp();
    const a = await createTestClass(app);
    const b = await createTestClass(app, { name: '8B', grade: 8 });
    expect(b.isCurrent).toBe(false);

    const list = await json<ClassInfo[]>(await request('/api/classes'));
    expect(list.map((c) => c.id)).toEqual([a.id, b.id]); // lớp hiện tại trước

    const one = await json<ClassInfo>(await request(`/api/classes/${b.id}`));
    expect(one.name).toBe('8B');

    const current = await json<ClassInfo>(await request('/api/classes/current'));
    expect(current.id).toBe(a.id);

    const missing = await request('/api/classes/9999');
    expect(missing.status).toBe(404);
    expect((await json<ApiErrorBody>(missing)).error.code).toBe('not_found');
    expect((await request('/api/classes/abc')).status).toBe(404);
  });

  it('POST /classes/:id/current chuyển cờ lớp hiện tại', async () => {
    const { app, request } = makeTestApp();
    const a = await createTestClass(app);
    const b = await createTestClass(app, { name: '8B', grade: 8 });
    const res = await request(`/api/classes/${b.id}/current`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect((await json<ClassInfo>(res)).isCurrent).toBe(true);
    const list = await json<ClassInfo[]>(await request('/api/classes'));
    expect(list.find((c) => c.id === a.id)?.isCurrent).toBe(false);
    expect(list.find((c) => c.id === b.id)?.isCurrent).toBe(true);
    expect((await json<ClassInfo>(await request('/api/classes/current'))).id).toBe(b.id);
    expect((await request('/api/classes/9999/current', { method: 'POST' })).status).toBe(404);
  });

  it('PUT /classes/:id cập nhật từng phần, không xoá trường khác', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const res = await request(`/api/classes/${cls.id}`, jsonInit('PUT', { teacherName: 'Thầy Minh', teacherPhone: '+84 912 345 678' }));
    expect(res.status).toBe(200);
    const updated = await json<ClassInfo>(res);
    expect(updated.teacherName).toBe('Thầy Minh');
    expect(updated.teacherPhone).toBe('+84912345678');
    expect(updated.schoolName).toBe('THCS Thử Nghiệm'); // không bị xoá
    expect(updated.name).toBe('7A');
    expect(updated.updatedAt >= cls.updatedAt).toBe(true);

    const bad = await request(`/api/classes/${cls.id}`, jsonInit('PUT', { hk2Start: '2026-01-01' }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('bad_request');

    const invalid = await request(`/api/classes/${cls.id}`, jsonInit('PUT', { grade: 3 }));
    expect(invalid.status).toBe(400);
    expect((await json<ApiErrorBody>(invalid)).error.code).toBe('validation');

    expect((await request('/api/classes/9999', jsonInit('PUT', { name: 'X' }))).status).toBe(404);
  });

  it('DELETE /classes/:id xoá cascade và chuyển lớp hiện tại', async () => {
    const { app, request } = makeTestApp();
    const a = await createTestClass(app);
    const b = await createTestClass(app, { name: '8B', grade: 8 });
    const s = await createTestStudent(app, a.id);
    expect((await request(`/api/students/${s.id}`)).status).toBe(200);

    const del = await request(`/api/classes/${a.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toMatchObject({ ok: true, id: a.id });
    expect((await request(`/api/classes/${a.id}`)).status).toBe(404);
    expect((await request(`/api/students/${s.id}`)).status).toBe(404);
    expect((await request(`/api/classes/${a.id}/students`)).status).toBe(404);

    const current = await json<ClassInfo>(await request('/api/classes/current'));
    expect(current.id).toBe(b.id);

    await request(`/api/classes/${b.id}`, { method: 'DELETE' });
    expect((await request('/api/classes/current')).status).toBe(404);
    expect(await json<Student[]>(await request('/api/classes'))).toEqual([]);
    expect((await request('/api/classes/9999', { method: 'DELETE' })).status).toBe(404);
  });
});
