import { describe, expect, it } from 'vitest';
import { DEFAULT_VIOLATION_TYPES } from '../../src/shared/constants';
import type { Commendation, DisciplineSummary, Violation, ViolationType, ViolationWithStudent } from '../../src/shared/types';
import type { SuggestMeasureResult } from '../../src/domain';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

const N_DEFAULTS = DEFAULT_VIOLATION_TYPES.length;

describe('API /violation-types', () => {
  it('GET: lớp mới có bộ mẫu riêng; ?classId → dùng chung + của lớp; không classId → chỉ dùng chung; 404/400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    expect(await json<ViolationType[]>(await request('/api/violation-types'))).toEqual([]);

    const ofClass = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    expect(ofClass.length).toBe(N_DEFAULTS);
    expect(ofClass[0]).toMatchObject({ code: 'DI_MUON', name: 'Đi học muộn', points: 2, severity: 'nhe', isActive: true, classId: cls.id, sortOrder: 1 });
    expect(ofClass.map((t) => t.sortOrder)).toEqual(ofClass.map((_, i) => i + 1));

    const sharedRes = await request('/api/violation-types', jsonInit('POST', { code: 'chung', name: 'Lỗi chung', points: 3, severity: 'vua' }));
    expect(sharedRes.status).toBe(201);
    const shared = await json<ViolationType>(sharedRes);
    expect(shared).toMatchObject({ classId: null, code: 'CHUNG', name: 'Lỗi chung', points: 3, severity: 'vua', isActive: true, sortOrder: 1 });
    expect((await json<ViolationType[]>(await request('/api/violation-types'))).map((t) => t.id)).toEqual([shared.id]);
    const both = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    expect(both.length).toBe(N_DEFAULTS + 1);
    expect(both.some((t) => t.id === shared.id)).toBe(true);

    expect((await request('/api/violation-types?classId=9999')).status).toBe(404);
    expect((await request('/api/violation-types?classId=abc')).status).toBe(400);
  });

  it('POST/PUT/DELETE: mã viết hoa, trùng mã cùng phạm vi → 409, khác phạm vi OK; xoá loại → vi phạm giữ lại với typeId null', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const student = await createTestStudent(app, cls.id);
    const types = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    const diMuon = types.find((t) => t.code === 'DI_MUON')!;

    // trùng mã trong lớp (kể cả viết thường) → 409; cùng mã ở phạm vi dùng chung → OK
    const dup = await request('/api/violation-types', jsonInit('POST', { classId: cls.id, code: 'di_muon', name: 'Trùng' }));
    expect(dup.status).toBe(409);
    const dupErr = await json<ApiErrorBody>(dup);
    expect(dupErr.error.code).toBe('conflict');
    expect(dupErr.error.details).toMatchObject({ code: 'DI_MUON', typeId: diMuon.id, classId: cls.id });
    const sharedSame = await request('/api/violation-types', jsonInit('POST', { code: 'DI_MUON', name: 'Đi muộn (chung)' }));
    expect(sharedSame.status).toBe(201);
    expect((await json<ViolationType>(sharedSame)).classId).toBeNull();
    expect((await request('/api/violation-types', jsonInit('POST', { code: 'di_muon', name: 'Trùng chung' }))).status).toBe(409);

    const created = await json<ViolationType>(
      await request('/api/violation-types', jsonInit('POST', { classId: cls.id, code: 'vape', name: 'Thuốc lá điện tử', points: 8, severity: 'nang', sortOrder: 99 })),
    );
    expect(created).toMatchObject({ classId: cls.id, code: 'VAPE', points: 8, severity: 'nang', sortOrder: 99 });
    const defaultOrder = await json<ViolationType>(await request('/api/violation-types', jsonInit('POST', { classId: cls.id, code: 'x1', name: 'X1' })));
    expect(defaultOrder.sortOrder).toBe(100); // max + 1 trong phạm vi lớp

    expect((await request('/api/violation-types', jsonInit('POST', { classId: 9999, code: 'A', name: 'A' }))).status).toBe(400);
    const bad = await request('/api/violation-types', jsonInit('POST', { code: '', name: '', points: 101 }));
    expect(bad.status).toBe(400);
    expect((await json<ApiErrorBody>(bad)).error.code).toBe('validation');

    // PUT từng phần
    const put = await request(`/api/violation-types/${diMuon.id}`, jsonInit('PUT', { points: 5, name: 'Đi học muộn (sửa)' }));
    expect(put.status).toBe(200);
    expect(await json<ViolationType>(put)).toMatchObject({ id: diMuon.id, code: 'DI_MUON', points: 5, name: 'Đi học muộn (sửa)', severity: 'nhe', classId: cls.id });
    expect((await request(`/api/violation-types/${diMuon.id}`, jsonInit('PUT', { code: 'vape' }))).status).toBe(409);
    expect((await request(`/api/violation-types/${diMuon.id}`, jsonInit('PUT', { code: 'di_muon' }))).status).toBe(200); // mã của chính nó
    // chuyển sang phạm vi dùng chung: đã có DI_MUON chung → 409
    expect((await request(`/api/violation-types/${diMuon.id}`, jsonInit('PUT', { classId: null }))).status).toBe(409);
    expect((await request(`/api/violation-types/${diMuon.id}`, jsonInit('PUT', { severity: 'x' }))).status).toBe(400);
    expect((await request('/api/violation-types/9999', jsonInit('PUT', { name: 'X' }))).status).toBe(404);

    // xoá loại lỗi đang được vi phạm tham chiếu → vi phạm còn, typeId null
    const v = await json<Violation>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: student.id, typeId: created.id, date: '2026-10-20' })));
    expect(v.typeId).toBe(created.id);
    const del = await request(`/api/violation-types/${created.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toEqual({ ok: true, id: created.id });
    const list = await json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations`));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: v.id, typeId: null, typeName: null, title: 'Thuốc lá điện tử', points: 8 });
    expect((await request(`/api/violation-types/${created.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('POST apply-defaults: classId null tạo bộ dùng chung, gọi 2 lần không nhân đôi; với lớp cũng idempotent', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app, { withDefaults: false });
    expect(await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`))).toEqual([]);

    const r1 = await request('/api/violation-types/apply-defaults', { method: 'POST' });
    expect(r1.status).toBe(200);
    const shared1 = await json<ViolationType[]>(r1);
    expect(shared1.length).toBe(N_DEFAULTS);
    expect(shared1.every((t) => t.classId === null)).toBe(true);
    expect(shared1.map((t) => t.code)).toEqual(DEFAULT_VIOLATION_TYPES.map((d) => d.code));
    const shared2 = await json<ViolationType[]>(await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: null })));
    expect(shared2.length).toBe(N_DEFAULTS);
    expect(shared2.map((t) => t.id)).toEqual(shared1.map((t) => t.id));
    expect((await json<ViolationType[]>(await request('/api/violation-types'))).length).toBe(N_DEFAULTS);

    const c1 = await json<ViolationType[]>(await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: cls.id })));
    expect(c1.length).toBe(2 * N_DEFAULTS); // dùng chung + của lớp
    expect(c1.filter((t) => t.classId === cls.id).length).toBe(N_DEFAULTS);
    const c2 = await json<ViolationType[]>(await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: cls.id })));
    expect(c2.length).toBe(2 * N_DEFAULTS);
    // xoá một loại của lớp rồi áp dụng lại → được thêm lại ở cuối, loại đã sửa không bị đụng
    const diMuon = c2.find((t) => t.classId === cls.id && t.code === 'DI_MUON')!;
    const noiTuc = c2.find((t) => t.classId === cls.id && t.code === 'NOI_TUC')!;
    await request(`/api/violation-types/${diMuon.id}`, { method: 'DELETE' });
    await request(`/api/violation-types/${noiTuc.id}`, jsonInit('PUT', { points: 9 }));
    const c3 = await json<ViolationType[]>(await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: cls.id })));
    expect(c3.filter((t) => t.classId === cls.id).length).toBe(N_DEFAULTS);
    const ofClass = c3.filter((t) => t.classId === cls.id);
    const readded = ofClass.find((t) => t.code === 'DI_MUON')!;
    expect(readded.sortOrder).toBe(Math.max(...ofClass.filter((t) => t.code !== 'DI_MUON').map((t) => t.sortOrder)) + 1);
    expect(ofClass.find((t) => t.code === 'NOI_TUC')).toMatchObject({ id: noiTuc.id, points: 9 });

    expect((await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: 9999 }))).status).toBe(404);
    expect((await request('/api/violation-types/apply-defaults', jsonInit('POST', { classId: 'x' }))).status).toBe(400);
  });
});

describe('API /violations', () => {
  it('POST: điền points/severity/title từ loại lỗi, ghi đè được; không typeId cần title; loại lỗi lạ / học sinh khác lớp → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const types = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    const diMuon = types.find((t) => t.code === 'DI_MUON')!;
    const dienThoai = types.find((t) => t.code === 'DIEN_THOAI')!;

    const r1 = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, typeId: diMuon.id, date: '2026-10-19' }));
    expect(r1.status).toBe(201);
    const v1 = await json<Violation>(r1);
    expect(v1).toMatchObject({
      studentId: an.id,
      typeId: diMuon.id,
      date: '2026-10-19',
      title: 'Đi học muộn',
      points: 2,
      severity: 'nhe',
      description: '',
      measure: null,
      measureBy: '',
      supportActivities: '',
      reporter: '',
      parentNotifiedAt: null,
      familyConfirmedAt: null,
      completedAt: null,
    });
    expect(v1.createdAt).toBeTruthy();
    expect(v1.updatedAt).toBeTruthy();

    const v2 = await json<Violation>(
      await request(
        `/api/classes/${cls.id}/violations`,
        jsonInit('POST', {
          studentId: an.id,
          typeId: dienThoai.id,
          date: '2026-10-20',
          title: 'Dùng điện thoại giờ Toán',
          points: 3,
          severity: 'nhe',
          measure: 'nhac_nho',
          measureBy: 'GVCN',
          reporter: 'GV Toán',
          parentNotifiedAt: '2026-10-20T08:00:00Z',
        }),
      ),
    );
    expect(v2).toMatchObject({ typeId: dienThoai.id, title: 'Dùng điện thoại giờ Toán', points: 3, severity: 'nhe', measure: 'nhac_nho', measureBy: 'GVCN', reporter: 'GV Toán', parentNotifiedAt: '2026-10-20T08:00:00Z' });

    const v3 = await json<Violation>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'Tự do' })));
    expect(v3).toMatchObject({ typeId: null, title: 'Tự do', points: 0, severity: 'nhe' });

    const noTitle = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, date: '2026-10-21' }));
    expect(noTitle.status).toBe(400);
    expect((await json<ApiErrorBody>(noTitle)).error.message).toContain('title');
    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, typeId: 9999, date: '2026-10-21' }))).status).toBe(400);

    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const otherType = (await json<ViolationType[]>(await request(`/api/violation-types?classId=${other.id}`))).find((t) => t.code === 'DI_MUON')!;
    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, typeId: otherType.id, date: '2026-10-21' }))).status).toBe(400);
    const foreignRes = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: foreign.id, typeId: diMuon.id, date: '2026-10-21' }));
    expect(foreignRes.status).toBe(400);
    expect((await json<ApiErrorBody>(foreignRes)).error.details).toEqual({ studentIds: [foreign.id] });

    const bad = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, date: '21/10/2026', severity: 'x' }));
    expect(bad.status).toBe(400);
    const err = await json<ApiErrorBody>(bad);
    expect(err.error.code).toBe('validation');
    expect((err.error.details as Array<{ path: string }>).map((d) => d.path)).toEqual(expect.arrayContaining(['date', 'severity']));
    expect((await request(`/api/classes/${cls.id}/violations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' })).status).toBe(400);
    expect((await request('/api/classes/9999/violations', jsonInit('POST', { studentId: an.id, date: '2026-10-21', title: 'X' }))).status).toBe(404);
  });

  it('POST bulk nhiều học sinh → 201 Violation[]; GET sắp xếp date desc, id desc; lọc from/to/severity/studentId/measure/q', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường' });
    const types = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    const diMuon = types.find((t) => t.code === 'DI_MUON')!;
    const noiTuc = types.find((t) => t.code === 'NOI_TUC')!;

    const bulkRes = await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentIds: [an.id, binh.id, cuong.id], typeId: diMuon.id, date: '2026-10-20', reporter: 'Sao đỏ' }));
    expect(bulkRes.status).toBe(201);
    const bulk = await json<Violation[]>(bulkRes);
    expect(bulk.map((v) => v.studentId)).toEqual([an.id, binh.id, cuong.id]);
    expect(bulk.every((v) => v.title === 'Đi học muộn' && v.points === 2 && v.severity === 'nhe' && v.reporter === 'Sao đỏ')).toBe(true);
    expect(new Set(bulk.map((v) => v.id)).size).toBe(3);

    // trùng id trong studentIds → gộp; rỗng → 400; có học sinh lạ → 400 và không ghi gì
    const dupIds = await json<Violation[]>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentIds: [an.id, an.id], date: '2026-10-01', title: 'Gộp' })));
    expect(dupIds).toHaveLength(1);
    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentIds: [], typeId: diMuon.id, date: '2026-10-20' }))).status).toBe(400);
    const before = (await json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations`))).length;
    expect((await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentIds: [an.id, 9999], typeId: diMuon.id, date: '2026-10-20' }))).status).toBe(400);
    expect((await json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations`))).length).toBe(before);

    await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, typeId: noiTuc.id, date: '2026-10-22', measure: 'phe_binh', measureBy: 'GVCN' }));
    await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: binh.id, date: '2026-10-15', title: 'Vẽ bậy lên bàn', severity: 'nang', points: 4, description: 'Bàn số 3' }));

    const all = await json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations`));
    expect(all.map((v) => v.date)).toEqual(['2026-10-22', '2026-10-20', '2026-10-20', '2026-10-20', '2026-10-15', '2026-10-01']);
    expect(all.slice(1, 4).map((v) => v.studentName)).toEqual(['Lê Văn Cường', 'Trần Thị Bình', 'Nguyễn Văn An']); // cùng ngày → id giảm dần
    expect(all[0]).toMatchObject({ studentName: 'Nguyễn Văn An', typeName: 'Nói tục, chửi bậy', title: 'Nói tục, chửi bậy', points: 3, severity: 'vua', measure: 'phe_binh' });
    expect(all[4]).toMatchObject({ studentName: 'Trần Thị Bình', typeId: null, typeName: null, title: 'Vẽ bậy lên bàn', severity: 'nang', points: 4 });

    const q = async (qs: string) => json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations?${qs}`));
    expect((await q('from=2026-10-20&to=2026-10-21')).length).toBe(3);
    expect((await q('from=2026-10-21')).map((v) => v.date)).toEqual(['2026-10-22']);
    expect((await q('to=2026-10-15')).map((v) => v.date)).toEqual(['2026-10-15', '2026-10-01']);
    expect((await q('severity=vua')).map((v) => v.title)).toEqual(['Nói tục, chửi bậy']);
    expect((await q(`studentId=${binh.id}`)).map((v) => v.date)).toEqual(['2026-10-20', '2026-10-15']);
    expect((await q('measure=phe_binh')).length).toBe(1);
    expect((await q('measure=none')).length).toBe(5);
    expect((await q(`q=${encodeURIComponent('noi tuc')}`)).map((v) => v.id)).toEqual([all[0]!.id]);
    expect((await q('q=cuong')).map((v) => v.studentName)).toEqual(['Lê Văn Cường']);
    expect((await q(`q=${encodeURIComponent('ban so 3')}`)).map((v) => v.title)).toEqual(['Vẽ bậy lên bàn']); // tìm trong mô tả
    expect((await request(`/api/classes/${cls.id}/violations?severity=xyz`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/violations?from=20-10-2026`)).status).toBe(400); // dateStr chỉ kiểm tra định dạng YYYY-MM-DD
    expect((await request(`/api/classes/${cls.id}/violations?studentId=abc`)).status).toBe(400);
    expect((await request('/api/classes/9999/violations')).status).toBe(404);
  });

  it('PUT: cập nhật từng phần; đổi typeId không tự đổi points/severity; title rỗng không loại lỗi → 400; DELETE; 404', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const types = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    const diMuon = types.find((t) => t.code === 'DI_MUON')!;
    const dienThoai = types.find((t) => t.code === 'DIEN_THOAI')!;
    const v = await json<Violation>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, typeId: diMuon.id, date: '2026-10-19' })));

    const put1 = await request(`/api/violations/${v.id}`, jsonInit('PUT', { typeId: dienThoai.id }));
    expect(put1.status).toBe(200);
    expect(await json<Violation>(put1)).toMatchObject({ id: v.id, typeId: dienThoai.id, points: 2, severity: 'nhe', title: 'Đi học muộn', date: '2026-10-19' });

    const put2 = await json<Violation>(
      await request(`/api/violations/${v.id}`, jsonInit('PUT', { measure: 'nhac_nho', measureBy: 'GVCN', measureNote: 'Đã nhắc', parentNotifiedAt: '2026-10-20T08:00:00Z', completedAt: '2026-10-21T00:00:00Z' })),
    );
    expect(put2).toMatchObject({ measure: 'nhac_nho', measureBy: 'GVCN', measureNote: 'Đã nhắc', parentNotifiedAt: '2026-10-20T08:00:00Z', completedAt: '2026-10-21T00:00:00Z', typeId: dienThoai.id, points: 2 });

    // bỏ loại lỗi nhưng title rỗng → 400; có title → OK; title rỗng nhưng có loại lỗi → lấy tên loại lỗi
    expect((await request(`/api/violations/${v.id}`, jsonInit('PUT', { typeId: null, title: '' }))).status).toBe(400);
    expect(await json<Violation>(await request(`/api/violations/${v.id}`, jsonInit('PUT', { typeId: null, title: 'Khác' })))).toMatchObject({ typeId: null, title: 'Khác', points: 2 });
    expect(await json<Violation>(await request(`/api/violations/${v.id}`, jsonInit('PUT', { typeId: diMuon.id, title: '' })))).toMatchObject({ typeId: diMuon.id, title: 'Đi học muộn', points: 2 });
    expect(await json<Violation>(await request(`/api/violations/${v.id}`, jsonInit('PUT', { measure: null, points: 0 })))).toMatchObject({ measure: null, points: 0 });

    expect((await request(`/api/violations/${v.id}`, jsonInit('PUT', { typeId: 9999 }))).status).toBe(400);
    expect((await request(`/api/violations/${v.id}`, jsonInit('PUT', { severity: 'x' }))).status).toBe(400);
    expect((await request(`/api/violations/${v.id}`, jsonInit('PUT', { studentId: foreign.id }))).status).toBe(400);
    expect((await request('/api/violations/9999', jsonInit('PUT', { title: 'X' }))).status).toBe(404);

    const del = await request(`/api/violations/${v.id}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await json(del)).toEqual({ ok: true, id: v.id });
    expect(await json<ViolationWithStudent[]>(await request(`/api/classes/${cls.id}/violations`))).toEqual([]);
    expect((await request(`/api/violations/${v.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await request('/api/violations/abc', { method: 'DELETE' })).status).toBe(404);
  });

  it('POST suggest-measure: leo thang theo TT19/2025 Điều 15 từ lịch sử biện pháp của học sinh', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const other = await createTestClass(app, { name: '8B', grade: 8 });
    const foreign = await createTestStudent(app, other.id, { fullName: 'Lạ' });
    const url = `/api/classes/${cls.id}/violations/suggest-measure`;
    const suggest = async (body: Record<string, unknown>) => {
      const res = await request(url, jsonInit('POST', body));
      expect(res.status).toBe(200);
      return json<SuggestMeasureResult>(res);
    };

    // lần đầu mức độ 1 → nhắc nhở
    const s1 = await suggest({ studentId: an.id, severity: 'nhe', date: '2026-10-20' });
    expect(s1.measure).toBe('nhac_nho');
    expect(s1.legalBasis).toBe('TT19/2025 Điều 15 khoản 1');
    expect(s1.reason).toContain('Nhắc nhở');

    // đã bị nhắc nhở → mức độ 1 tiếp theo: phê bình
    const v1 = await json<Violation>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, date: '2026-10-10', title: 'Đi muộn', measure: 'nhac_nho' })));
    expect((await suggest({ studentId: an.id, severity: 'nhe', date: '2026-10-20' })).measure).toBe('phe_binh');
    expect((await suggest({ studentId: an.id, severity: 'vua', date: '2026-10-20' })).measure).toBe('phe_binh');
    // học sinh khác không bị ảnh hưởng; ngày xét trước vi phạm cũ → không tính
    expect((await suggest({ studentId: binh.id, severity: 'nhe', date: '2026-10-20' })).measure).toBe('nhac_nho');
    expect((await suggest({ studentId: an.id, severity: 'nhe', date: '2026-10-05' })).measure).toBe('nhac_nho');

    // đã bị phê bình → mức độ 2 tiếp theo: tự kiểm điểm; mức độ 1 vẫn phê bình
    const v2 = await json<Violation>(await request(`/api/classes/${cls.id}/violations`, jsonInit('POST', { studentId: an.id, date: '2026-10-15', title: 'Nói tục', severity: 'vua', measure: 'phe_binh' })));
    expect((await suggest({ studentId: an.id, severity: 'vua', date: '2026-10-20' })).measure).toBe('tu_kiem_diem');
    expect((await suggest({ studentId: an.id, severity: 'nhe', date: '2026-10-20' })).measure).toBe('phe_binh');
    // bỏ qua vi phạm đang sửa
    expect((await suggest({ studentId: an.id, severity: 'vua', date: '2026-10-20', excludeId: v2.id })).measure).toBe('phe_binh');
    // mức độ 3 → tự kiểm điểm bất kể lịch sử
    expect((await suggest({ studentId: binh.id, severity: 'nang', date: '2026-10-20' })).legalBasis).toBe('TT19/2025 Điều 15 khoản 3');
    // vi phạm chưa có biện pháp / biện pháp 'khac' không tính leo thang
    await request(`/api/violations/${v1.id}`, jsonInit('PUT', { measure: 'khac' }));
    await request(`/api/violations/${v2.id}`, jsonInit('PUT', { measure: null }));
    expect((await suggest({ studentId: an.id, severity: 'nhe', date: '2026-10-20' })).measure).toBe('nhac_nho');

    const foreignRes = await request(url, jsonInit('POST', { studentId: foreign.id, severity: 'nhe', date: '2026-10-20' }));
    expect(foreignRes.status).toBe(400);
    expect((await request(url, jsonInit('POST', { studentId: an.id, date: '2026-10-20' }))).status).toBe(400);
    expect((await request('/api/classes/9999/violations/suggest-measure', jsonInit('POST', { studentId: an.id, severity: 'nhe', date: '2026-10-20' }))).status).toBe(404);
  });
});

describe('GET /classes/:classId/discipline/summary', () => {
  it('byStudent: thiDuaPoints = basePoints − points + commendationPoints, xếp hạng; byType; byWeek; mặc định tuần hiện tại', async () => {
    const { app, ctx, request } = makeTestApp();
    ctx.now = () => new Date('2026-10-21T02:00:00Z'); // thứ Tư 21/10/2026, 09:00 giờ VN → tuần 19/10–25/10
    const cls = await createTestClass(app);
    const an = await createTestStudent(app, cls.id, { fullName: 'Nguyễn Văn An' });
    const binh = await createTestStudent(app, cls.id, { fullName: 'Trần Thị Bình' });
    const cuong = await createTestStudent(app, cls.id, { fullName: 'Lê Văn Cường' });
    const dung = await createTestStudent(app, cls.id, { fullName: 'Phạm Thị Dung' });
    const gone = await createTestStudent(app, cls.id, { fullName: 'Vũ Đã Chuyển', status: 'transferred_out' });
    const types = await json<ViolationType[]>(await request(`/api/violation-types?classId=${cls.id}`));
    const t = (code: string) => types.find((x) => x.code === code)!;
    const vio = (body: Record<string, unknown>) => request(`/api/classes/${cls.id}/violations`, jsonInit('POST', body));
    await vio({ studentId: an.id, typeId: t('DI_MUON').id, date: '2026-10-19' }); // 2
    await vio({ studentId: an.id, typeId: t('NOI_TUC').id, date: '2026-10-21' }); // 3
    await vio({ studentId: binh.id, typeId: t('DIEN_THOAI').id, date: '2026-10-20' }); // 5
    await vio({ studentId: dung.id, date: '2026-10-18', title: 'Ngoài tuần', points: 50 }); // tuần trước
    await vio({ studentId: dung.id, date: '2026-10-26', title: 'Ngoài tuần', points: 50 }); // tuần sau
    await vio({ studentId: gone.id, typeId: t('DI_MUON').id, date: '2026-10-20' }); // học sinh đã chuyển → bỏ qua
    const com = await request(`/api/classes/${cls.id}/commendations`, jsonInit('POST', { studentId: cuong.id, date: '2026-10-22', title: 'Giúp bạn' }));
    expect((await json<Commendation>(com)).points).toBe(2);

    const res = await request(`/api/classes/${cls.id}/discipline/summary`);
    expect(res.status).toBe(200);
    const s = await json<DisciplineSummary>(res);
    expect(s.from).toBe('2026-10-19');
    expect(s.to).toBe('2026-10-25');
    expect(s.byStudent.map((r) => [r.studentName, r.violations, r.points, r.commendationPoints, r.thiDuaPoints, r.rank])).toEqual([
      ['Lê Văn Cường', 0, 0, 2, 102, 1],
      ['Phạm Thị Dung', 0, 0, 0, 100, 2],
      ['Nguyễn Văn An', 2, 5, 0, 95, 3],
      ['Trần Thị Bình', 1, 5, 0, 95, 3],
    ]);
    expect(s.byStudent.find((r) => r.studentId === gone.id)).toBeUndefined();
    expect(s.byType).toEqual([
      { typeId: t('DIEN_THOAI').id, name: 'Sử dụng điện thoại trong giờ học không được phép', count: 1, points: 5 },
      { typeId: t('NOI_TUC').id, name: 'Nói tục, chửi bậy', count: 1, points: 3 },
      { typeId: t('DI_MUON').id, name: 'Đi học muộn', count: 1, points: 2 },
    ]);
    expect(s.byWeek).toEqual([{ weekStart: '2026-10-19', weekEnd: '2026-10-25', violations: 3, points: 10 }]);

    // khoảng 2 tuần: vi phạm không loại lỗi gộp theo title; nhiều tuần
    const s2 = await json<DisciplineSummary>(await request(`/api/classes/${cls.id}/discipline/summary?from=2026-10-12&to=2026-10-25`));
    expect(s2.byWeek).toEqual([
      { weekStart: '2026-10-12', weekEnd: '2026-10-18', violations: 1, points: 50 },
      { weekStart: '2026-10-19', weekEnd: '2026-10-25', violations: 3, points: 10 },
    ]);
    expect(s2.byStudent.map((r) => [r.studentName, r.thiDuaPoints, r.rank])).toEqual([
      ['Lê Văn Cường', 102, 1],
      ['Nguyễn Văn An', 95, 2],
      ['Trần Thị Bình', 95, 2],
      ['Phạm Thị Dung', 50, 4],
    ]);
    expect(s2.byType[0]).toEqual({ typeId: null, name: 'Ngoài tuần', count: 1, points: 50 });

    // chỉ có from → to = cuối tuần chứa from; chỉ có to → from = đầu tuần chứa to
    const s3 = await json<DisciplineSummary>(await request(`/api/classes/${cls.id}/discipline/summary?from=2026-10-12`));
    expect([s3.from, s3.to]).toEqual(['2026-10-12', '2026-10-18']);
    const s4 = await json<DisciplineSummary>(await request(`/api/classes/${cls.id}/discipline/summary?to=2026-10-28`));
    expect([s4.from, s4.to]).toEqual(['2026-10-26', '2026-10-28']); // to giữ nguyên, from = đầu tuần chứa to
    expect(s4.byWeek).toEqual([{ weekStart: '2026-10-26', weekEnd: '2026-11-01', violations: 1, points: 50 }]); // mốc tuần thật, chỉ đếm trong [from, to]

    // cài đặt thi đua: điểm gốc, tuần bắt đầu Chủ nhật
    await request('/api/settings', jsonInit('PUT', { thiDua: { basePoints: 50, weekStartsOn: 0 } }));
    const s5 = await json<DisciplineSummary>(await request(`/api/classes/${cls.id}/discipline/summary`));
    expect([s5.from, s5.to]).toEqual(['2026-10-18', '2026-10-24']);
    expect(s5.byWeek).toEqual([{ weekStart: '2026-10-18', weekEnd: '2026-10-24', violations: 4, points: 60 }]);
    expect(s5.byStudent.map((r) => [r.studentName, r.thiDuaPoints, r.rank])).toEqual([
      ['Lê Văn Cường', 52, 1],
      ['Nguyễn Văn An', 45, 2],
      ['Trần Thị Bình', 45, 2],
      ['Phạm Thị Dung', 0, 4],
    ]);

    expect((await request(`/api/classes/${cls.id}/discipline/summary?from=2026-10-20&to=2026-10-19`)).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/discipline/summary?from=20-10-2026`)).status).toBe(400);
    expect((await request('/api/classes/9999/discipline/summary')).status).toBe(404);

    // lớp chưa có học sinh → mảng rỗng
    const empty = await createTestClass(app, { name: '9C', grade: 9 });
    const s6 = await json<DisciplineSummary>(await request(`/api/classes/${empty.id}/discipline/summary`));
    expect(s6.byStudent).toEqual([]);
    expect(s6.byType).toEqual([]);
    expect(s6.byWeek).toHaveLength(1);
  });
});
