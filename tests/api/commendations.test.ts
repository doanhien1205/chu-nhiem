import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMENDATION_POINTS } from '../../src/shared/constants';
import type { Commendation, CommendationKind } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

describe('API /commendations', () => {
  it('POST: points mặc định theo kind khi không gửi; gửi 0 giữ 0; kind mặc định; title bắt buộc; học sinh khác lớp → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/commendations`;

    for (const kind of Object.keys(DEFAULT_COMMENDATION_POINTS) as CommendationKind[]) {
      const res = await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-20', kind, title: `Khen ${kind}` }));
      expect(res.status).toBe(201);
      const c = await json<Commendation>(res);
      expect(c).toMatchObject({ studentId: an.id, date: '2026-10-20', kind, title: `Khen ${kind}`, points: DEFAULT_COMMENDATION_POINTS[kind], note: '' });
      expect(c.id).toBeGreaterThan(0);
    }

    const noKind = await json<Commendation>(await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'Mặc định' })));
    expect(noKind).toMatchObject({ kind: 'tuyen_duong_lop', points: DEFAULT_COMMENDATION_POINTS.tuyen_duong_lop });
    const zero = await json<Commendation>(await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', kind: 'giay_khen', title: 'Không điểm', points: 0 })));
    expect(zero.points).toBe(0);
    const seven = await json<Commendation>(await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', kind: 'khac', title: 'Bảy', points: 7, note: 'Ghi chú' })));
    expect(seven).toMatchObject({ points: 7, note: 'Ghi chú' });

    const noTitle = await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: '' }));
    expect(noTitle.status).toBe(400);
    const err = await json<ApiErrorBody>(noTitle);
    expect(err.error.code).toBe('validation');
    expect((err.error.details as Array<{ path: string }>).map((d) => d.path)).toContain('title');
    expect((await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', kind: 'x', title: 'A' }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'A', points: null }))).status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'A', points: 101 }))).status).toBe(400);
    const foreignRes = await request(url, jsonInit('POST', { studentId: foreign.id, date: '2026-10-21', title: 'A' }));
    expect(foreignRes.status).toBe(400);
    expect((await json<ApiErrorBody>(foreignRes)).error.details).toEqual({ studentIds: [foreign.id] });
    expect((await request('/api/classes/9999/commendations', jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'A' }))).status).toBe(404);
  });

  it('GET: ngày giảm dần rồi id giảm dần; lọc studentId/from/to; PUT từng phần (đổi kind không tự đổi points); DELETE; 404', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/commendations`;
    const add = async (studentId: number, date: string, title: string) =>
      json<Commendation>(await request(url, jsonInit('POST', { studentId, date, title })));
    const a1 = await add(an.id, '2026-10-10', 'A1');
    const a2 = await add(an.id, '2026-10-20', 'A2');
    const b1 = await add(binh.id, '2026-10-15', 'B1');
    const b2 = await add(binh.id, '2026-10-20', 'B2');
    await json<Commendation>(await request(`/api/classes/${other.id}/commendations`, jsonInit('POST', { studentId: foreign.id, date: '2026-10-20', title: 'Lớp khác' })));

    const all = await json<Commendation[]>(await request(url));
    expect(all.map((c) => c.id)).toEqual([b2.id, a2.id, b1.id, a1.id]);
    expect((await json<Commendation[]>(await request(`${url}?studentId=${an.id}`))).map((c) => c.id)).toEqual([a2.id, a1.id]);
    expect((await json<Commendation[]>(await request(`${url}?from=2026-10-15&to=2026-10-19`))).map((c) => c.id)).toEqual([b1.id]);
    expect((await json<Commendation[]>(await request(`${url}?from=2026-10-20`))).map((c) => c.id)).toEqual([b2.id, a2.id]);
    expect(await json<Commendation[]>(await request(`${url}?studentId=${foreign.id}`))).toEqual([]);
    expect((await request(`${url}?from=bad`)).status).toBe(400);
    expect((await request(`${url}?studentId=0`)).status).toBe(400);
    expect((await request('/api/classes/9999/commendations')).status).toBe(404);

    // PUT từng phần
    const put = await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { kind: 'giay_khen' }));
    expect(put.status).toBe(200);
    expect(await json<Commendation>(put)).toMatchObject({ id: a1.id, kind: 'giay_khen', points: DEFAULT_COMMENDATION_POINTS.tuyen_duong_lop, title: 'A1', date: '2026-10-10' });
    expect(await json<Commendation>(await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { points: 10, note: 'Sửa', date: '2026-10-11' })))).toMatchObject({
      kind: 'giay_khen',
      points: 10,
      note: 'Sửa',
      date: '2026-10-11',
    });
    expect(await json<Commendation>(await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { studentId: binh.id })))).toMatchObject({ studentId: binh.id });
    expect((await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { title: '' }))).status).toBe(400);
    expect((await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { studentId: foreign.id }))).status).toBe(400);
    expect((await request(`/api/commendations/${a1.id}`, jsonInit('PUT', { kind: 'x' }))).status).toBe(400);
    expect((await request('/api/commendations/9999', jsonInit('PUT', { note: 'X' }))).status).toBe(404);

    // DELETE
    const del = await request(`/api/commendations/${a1.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toEqual({ ok: true, id: a1.id });
    expect((await json<Commendation[]>(await request(url))).map((c) => c.id)).toEqual([b2.id, a2.id, b1.id]);
    expect((await request(`/api/commendations/${a1.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request('/api/commendations/abc', { method: 'DELETE' })).status).toBe(404);
  });
});
