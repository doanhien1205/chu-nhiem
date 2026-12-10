/**
 * Tổ chức lớp: ban cán sự (students.role) và các tổ (students.group_no) – docs/DESIGN.md mục 9.3.
 * Quy tắc: một lớp một lớp trưởng; mỗi tổ một tổ trưởng; chỉ xét học sinh đang học (active).
 */
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { students } from '../db/schema';
import { badRequest } from '../lib/errors';
import { nowIso } from '../lib/util';
import type { ClassOrganization, StudentRole } from '../../shared/types';
import type { StudentRow } from './mappers';
import { compareVietnameseName, listStudentRows, sortStudentRows } from './students';

/** Thứ tự hiển thị ban cán sự */
export const ROLE_ORDER: readonly StudentRole[] = ['lop_truong', 'lop_pho_hoc_tap', 'lop_pho_lao_dong', 'lop_pho_van_the', 'thu_quy', 'sao_do', 'to_truong', 'to_pho'];

const roleRank = (role: string): number => {
  const i = ROLE_ORDER.indexOf(role as StudentRole);
  return i < 0 ? ROLE_ORDER.length : i;
};
/** Trong tổ: tổ trưởng trước, tổ phó, rồi các bạn khác (theo tên) */
const groupRoleRank = (role: string): number => (role === 'to_truong' ? 0 : role === 'to_pho' ? 1 : 2);

const asRole = (r: string): StudentRole => (r || '') as StudentRole;

export function getOrganization(db: DbOrTx, classId: number): ClassOrganization {
  const rows = listStudentRows(db, classId, { status: 'active' }); // đã sắp xếp sortOrder → tên
  const order = new Map(rows.map((r, i) => [r.id, i] as const));
  const byName = (a: StudentRow, b: StudentRow) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);

  const roles = rows
    .filter((r) => r.role)
    .sort((a, b) => roleRank(a.role) - roleRank(b.role) || (a.groupNo ?? 0) - (b.groupNo ?? 0) || byName(a, b))
    .map((r) => ({ role: asRole(r.role), studentId: r.id, studentName: r.fullName }));

  const groupMap = new Map<number, StudentRow[]>();
  for (const r of rows) {
    if (r.groupNo === null || r.groupNo === undefined) continue;
    const list = groupMap.get(r.groupNo);
    if (list) list.push(r);
    else groupMap.set(r.groupNo, [r]);
  }
  const groups = [...groupMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([groupNo, list]) => ({
      groupNo,
      students: list
        .sort((a, b) => groupRoleRank(a.role) - groupRoleRank(b.role) || byName(a, b))
        .map((r) => ({ studentId: r.id, studentName: r.fullName, role: asRole(r.role) })),
    }));

  const unassigned = rows.filter((r) => r.groupNo === null || r.groupNo === undefined).map((r) => ({ studentId: r.id, studentName: r.fullName }));
  return { roles, groups, unassigned };
}

export interface GroupAssignment {
  studentId: number;
  groupNo: number | null;
  role?: StudentRole;
}

/**
 * Cập nhật tổ (và chức vụ nếu gửi) cho từng học sinh. Mọi học sinh phải thuộc lớp (400).
 * Đặt lớp trưởng mới → bỏ lớp trưởng cũ; đặt tổ trưởng → bỏ tổ trưởng khác cùng tổ.
 */
export function assignGroups(db: DbOrTx, classId: number, assignments: ReadonlyArray<GroupAssignment>): ClassOrganization {
  const rows = db.select().from(students).where(eq(students.classId, classId)).all();
  const byId = new Map(rows.map((r) => [r.id, r] as const));
  const foreign = [...new Set(assignments.map((a) => a.studentId))].filter((id) => !byId.has(id));
  if (foreign.length) throw badRequest('Có học sinh không thuộc lớp này', { studentIds: foreign });

  const now = nowIso();
  const setRow = (r: StudentRow, patch: { groupNo?: number | null; role?: string }) => {
    if (patch.groupNo !== undefined) r.groupNo = patch.groupNo;
    if (patch.role !== undefined) r.role = patch.role;
    db.update(students).set({ groupNo: r.groupNo, role: r.role, updatedAt: now }).where(eq(students.id, r.id)).run();
  };

  for (const a of assignments) {
    const r = byId.get(a.studentId)!;
    setRow(r, { groupNo: a.groupNo, role: a.role });
    if (r.role === 'lop_truong') {
      for (const o of rows) if (o.id !== r.id && o.role === 'lop_truong') setRow(o, { role: '' });
    }
    if (r.role === 'to_truong' && r.groupNo !== null) {
      for (const o of rows) if (o.id !== r.id && o.role === 'to_truong' && o.groupNo === r.groupNo) setRow(o, { role: '' });
    }
  }
  return getOrganization(db, classId);
}

/**
 * Chia đều học sinh đang học vào `count` tổ theo thứ tự tên, xen kẽ nam/nữ (giữ nguyên chức vụ).
 * Nam và nữ được sắp theo tên rồi đan xen, sau đó chia lần lượt vào các tổ → mỗi tổ chênh nhau tối đa 1 học sinh,
 * tỉ lệ nam/nữ gần bằng nhau giữa các tổ.
 */
export function autoGroups(db: DbOrTx, classId: number, count: number): ClassOrganization {
  if (!Number.isInteger(count) || count < 1 || count > 10) throw badRequest('Số tổ phải từ 1 đến 10', { count });
  const rows = listStudentRows(db, classId, { status: 'active' });
  const sorted = [...rows].sort((a, b) => compareVietnameseName(a.fullName, b.fullName) || a.id - b.id);
  const boys = sorted.filter((r) => r.gender === 'nam');
  const others = sorted.filter((r) => r.gender !== 'nam');
  const interleaved: StudentRow[] = [];
  for (let i = 0; i < Math.max(boys.length, others.length); i++) {
    if (boys[i]) interleaved.push(boys[i]!);
    if (others[i]) interleaved.push(others[i]!);
  }
  const now = nowIso();
  interleaved.forEach((r, i) => {
    db.update(students)
      .set({ groupNo: (i % count) + 1, updatedAt: now })
      .where(eq(students.id, r.id))
      .run();
  });
  return getOrganization(db, classId);
}

/** Học sinh active của lớp đã sắp xếp (tiện cho route khác) */
export function activeStudentsSorted(db: DbOrTx, classId: number): StudentRow[] {
  return sortStudentRows(listStudentRows(db, classId, { status: 'active' }));
}
