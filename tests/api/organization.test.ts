import { describe, expect, it } from 'vitest';
import type { Hono } from 'hono';
import type { ClassOrganization, StudentWithGuardians } from '../../src/shared/types';
import { createTestClass, createTestStudent, json, jsonInit, makeTestApp, type ApiErrorBody } from './helpers';

const org = async (request: (p: string, i?: RequestInit) => Promise<Response>, classId: number) => json<ClassOrganization>(await request(`/api/classes/${classId}/organization`));
const put = (request: (p: string, i?: RequestInit) => Promise<Response>, classId: number, assignments: unknown[]) =>
  request(`/api/classes/${classId}/organization`, jsonInit('PUT', { assignments }));

async function makeStudents(app: Hono, classId: number, names: Array<[string, 'nam' | 'nu']>): Promise<StudentWithGuardians[]> {
  const out: StudentWithGuardians[] = [];
  for (const [fullName, gender] of names) out.push(await createTestStudent(app, classId, { fullName, gender }));
  return out;
}

describe('API /classes/:classId/organization', () => {
  it('GET: lớp mới → không chức vụ, không tổ, mọi học sinh đang học chưa xếp (theo tên); học sinh nghỉ học không hiện', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const [an, binh, cuong] = await makeStudents(app, cls.id, [
      ['Nguyễn Văn An', 'nam'],
      ['Lê Thị Bình', 'nu'],
      ['Trần Văn Cường', 'nam'],
    ]);
    await createTestStudent(app, cls.id, { fullName: 'Phạm Thị Dung', status: 'dropped', groupNo: 1, role: 'to_truong' });

    const o = await org(request, cls.id);
    expect(o).toEqual({
      roles: [],
      groups: [],
      unassigned: [
        { studentId: an!.id, studentName: 'Nguyễn Văn An' },
        { studentId: binh!.id, studentName: 'Lê Thị Bình' },
        { studentId: cuong!.id, studentName: 'Trần Văn Cường' },
      ],
    });
    expect((await request('/api/classes/9999/organization')).status).toBe(404);
  });

  it('PUT: xếp tổ + chức vụ; thứ tự ban cán sự; tổ trưởng đứng đầu tổ; 1 lớp trưởng duy nhất; mỗi tổ 1 tổ trưởng; học sinh khác lớp → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const other = await createTestClass(app, { name: '7B' });
    const [an, binh, cuong, dung, em] = await makeStudents(app, cls.id, [
      ['Nguyễn Văn An', 'nam'],
      ['Lê Thị Bình', 'nu'],
      ['Trần Văn Cường', 'nam'],
      ['Phạm Thị Dung', 'nu'],
      ['Hoàng Văn Em', 'nam'],
    ]);
    const stranger = await createTestStudent(app, other.id, { fullName: 'Người Lạ' });

    const res = await put(request, cls.id, [
      { studentId: cuong!.id, groupNo: 1, role: 'to_truong' },
      { studentId: an!.id, groupNo: 1 },
      { studentId: dung!.id, groupNo: 2, role: 'lop_truong' },
      { studentId: binh!.id, groupNo: 2, role: 'thu_quy' },
      { studentId: em!.id, groupNo: 2, role: 'to_pho' },
    ]);
    expect(res.status).toBe(200);
    let o = await json<ClassOrganization>(res);
    expect(o.roles).toEqual([
      { role: 'lop_truong', studentId: dung!.id, studentName: 'Phạm Thị Dung' },
      { role: 'thu_quy', studentId: binh!.id, studentName: 'Lê Thị Bình' },
      { role: 'to_truong', studentId: cuong!.id, studentName: 'Trần Văn Cường' },
      { role: 'to_pho', studentId: em!.id, studentName: 'Hoàng Văn Em' },
    ]);
    expect(o.groups).toEqual([
      {
        groupNo: 1,
        students: [
          { studentId: cuong!.id, studentName: 'Trần Văn Cường', role: 'to_truong' },
          { studentId: an!.id, studentName: 'Nguyễn Văn An', role: '' },
        ],
      },
      {
        groupNo: 2,
        students: [
          { studentId: em!.id, studentName: 'Hoàng Văn Em', role: 'to_pho' },
          { studentId: binh!.id, studentName: 'Lê Thị Bình', role: 'thu_quy' },
          { studentId: dung!.id, studentName: 'Phạm Thị Dung', role: 'lop_truong' },
        ],
      },
    ]);
    expect(o.unassigned).toEqual([]);
    expect(await org(request, cls.id)).toEqual(o);

    // tổ trưởng mới cùng tổ → tổ trưởng cũ mất chức
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: an!.id, groupNo: 1, role: 'to_truong' }]));
    expect(o.groups[0]!.students).toEqual([
      { studentId: an!.id, studentName: 'Nguyễn Văn An', role: 'to_truong' },
      { studentId: cuong!.id, studentName: 'Trần Văn Cường', role: '' },
    ]);
    expect(o.roles.filter((r) => r.role === 'to_truong')).toEqual([{ role: 'to_truong', studentId: an!.id, studentName: 'Nguyễn Văn An' }]);

    // lớp trưởng mới → lớp trưởng cũ mất chức (chỉ 1 lớp trưởng)
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: cuong!.id, groupNo: 1, role: 'lop_truong' }]));
    expect(o.roles.filter((r) => r.role === 'lop_truong')).toEqual([{ role: 'lop_truong', studentId: cuong!.id, studentName: 'Trần Văn Cường' }]);
    expect(o.groups[1]!.students.find((s) => s.studentId === dung!.id)!.role).toBe('');

    // tổ trưởng chuyển sang tổ đã có tổ trưởng → tổ trưởng cũ của tổ đó mất chức; bỏ tổ (null) giữ chức vụ
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: binh!.id, groupNo: 2, role: 'to_truong' }]));
    expect(o.groups[1]!.students[0]).toEqual({ studentId: binh!.id, studentName: 'Lê Thị Bình', role: 'to_truong' });
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: an!.id, groupNo: 2 }]));
    // trong tổ: tổ trưởng → tổ phó → còn lại theo tên
    expect(o.groups[1]!.students.map((s) => [s.studentId, s.role])).toEqual([
      [an!.id, 'to_truong'],
      [em!.id, 'to_pho'],
      [binh!.id, ''],
      [dung!.id, ''],
    ]);
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: an!.id, groupNo: null }]));
    expect(o.unassigned).toEqual([{ studentId: an!.id, studentName: 'Nguyễn Văn An' }]);
    expect(o.roles.some((r) => r.studentId === an!.id && r.role === 'to_truong')).toBe(true);
    o = await json<ClassOrganization>(await put(request, cls.id, [{ studentId: an!.id, groupNo: null, role: '' }]));
    expect(o.roles.some((r) => r.studentId === an!.id)).toBe(false);

    // học sinh lớp khác / không tồn tại → 400; validation → 400; lớp lạ → 404
    const foreign = await put(request, cls.id, [{ studentId: stranger.id, groupNo: 1 }]);
    expect(foreign.status).toBe(400);
    expect((await json<ApiErrorBody>(foreign)).error.details).toEqual({ studentIds: [stranger.id] });
    expect((await put(request, cls.id, [{ studentId: 999999, groupNo: 1 }])).status).toBe(400);
    expect((await put(request, cls.id, [{ studentId: an!.id, groupNo: 0 }])).status).toBe(400);
    expect((await put(request, cls.id, [{ studentId: an!.id, groupNo: 1, role: 'hieu_truong' }])).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/organization`, jsonInit('PUT', {}))).status).toBe(400);
    expect((await put(request, 9999, [])).status).toBe(404);
  });

  it('POST auto-groups: chia đều theo tên, xen kẽ nam/nữ, giữ chức vụ; count ngoài 1..10 → 400', async () => {
    const { app, request } = makeTestApp();
    const cls = await createTestClass(app);
    const list = await makeStudents(app, cls.id, [
      ['Nguyễn Văn An', 'nam'],
      ['Lê Thị Bình', 'nu'],
      ['Trần Văn Cường', 'nam'],
      ['Phạm Thị Dung', 'nu'],
      ['Hoàng Văn Em', 'nam'],
      ['Vũ Thị Giang', 'nu'],
      ['Đỗ Văn Hùng', 'nam'],
      ['Bùi Thị Lan', 'nu'],
      ['Ngô Văn Minh', 'nam'],
      ['Đặng Thị Nga', 'nu'],
    ]);
    await createTestStudent(app, cls.id, { fullName: 'Đã Chuyển Trường', status: 'transferred_out' });
    const gender = new Map(list.map((s) => [s.id, s.gender]));
    const an = list[0]!;
    await put(request, cls.id, [{ studentId: an.id, groupNo: 1, role: 'lop_truong' }]);

    const res = await request(`/api/classes/${cls.id}/organization/auto-groups`, jsonInit('POST', { count: 3 }));
    expect(res.status).toBe(200);
    const o = await json<ClassOrganization>(res);
    expect(o.groups.map((g) => g.groupNo)).toEqual([1, 2, 3]);
    expect(o.groups.map((g) => g.students.length)).toEqual([4, 3, 3]);
    expect(o.unassigned).toEqual([]);
    for (const g of o.groups) {
      const genders = g.students.map((s) => gender.get(s.studentId));
      expect(genders.filter((x) => x === 'nam').length).toBeGreaterThanOrEqual(1);
      expect(genders.filter((x) => x === 'nu').length).toBeGreaterThanOrEqual(1);
    }
    // thứ tự tên: An (nam) → tổ 1, Bình (nữ) → tổ 2, Cường → tổ 3, Dung → tổ 1 ...
    const groupOf = new Map(o.groups.flatMap((g) => g.students.map((s) => [s.studentId, g.groupNo] as const)));
    expect(['An', 'Bình', 'Cường', 'Dung', 'Em', 'Giang'].map((n) => groupOf.get(list.find((s) => s.fullName.endsWith(' ' + n))!.id))).toEqual([1, 2, 3, 1, 2, 3]);
    expect(o.roles).toEqual([{ role: 'lop_truong', studentId: an.id, studentName: 'Nguyễn Văn An' }]);
    expect(o.groups.flatMap((g) => g.students).length).toBe(10); // học sinh đã chuyển trường không được xếp
    expect(await org(request, cls.id)).toEqual(o);

    const one = await json<ClassOrganization>(await request(`/api/classes/${cls.id}/organization/auto-groups`, jsonInit('POST', { count: 1 })));
    expect(one.groups).toHaveLength(1);
    expect(one.groups[0]!.students).toHaveLength(10);

    expect((await request(`/api/classes/${cls.id}/organization/auto-groups`, jsonInit('POST', { count: 0 }))).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/organization/auto-groups`, jsonInit('POST', { count: 11 }))).status).toBe(400);
    expect((await request(`/api/classes/${cls.id}/organization/auto-groups`, jsonInit('POST', {}))).status).toBe(400);
    expect((await request('/api/classes/9999/organization/auto-groups', jsonInit('POST', { count: 2 }))).status).toBe(404);
  });
});
