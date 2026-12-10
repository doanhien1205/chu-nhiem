import { and, asc, count, desc, eq, max } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { guardians, students } from '../db/schema';
import { conflict, notFound } from '../lib/errors';
import { normalizePhoneVN, nowIso, removeDiacritics } from '../lib/util';
import type { GuardianInput } from '../../shared/schemas';
import type { Guardian, Student, StudentStatus, StudentWithGuardians } from '../../shared/types';
import { toGuardian, toStudent, toStudentWithGuardians, type GuardianRow, type StudentRow } from './mappers';

// ---------- Sắp xếp tên tiếng Việt ----------

const collator = new Intl.Collator('vi', { sensitivity: 'base' });
const collatorStrict = new Intl.Collator('vi');

function splitName(full: string): { given: string; family: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  const given = parts[parts.length - 1] ?? '';
  return { given, family: parts.slice(0, -1).join(' ') };
}

/** So sánh theo TÊN (từ cuối) rồi họ/đệm, thứ tự bảng chữ cái tiếng Việt */
export function compareVietnameseName(a: string, b: string): number {
  const pa = splitName(a);
  const pb = splitName(b);
  return (
    collator.compare(pa.given, pb.given) ||
    collatorStrict.compare(pa.given, pb.given) ||
    collator.compare(pa.family, pb.family) ||
    collatorStrict.compare(pa.family, pb.family)
  );
}

/** sortOrder → tên tiếng Việt → id */
export function sortStudentRows<T extends { sortOrder: number; fullName: string; id: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.sortOrder - b.sortOrder || compareVietnameseName(a.fullName, b.fullName) || a.id - b.id);
}

// ---------- Truy vấn ----------

export interface ListStudentsOptions {
  status?: StudentStatus;
  /** tìm không dấu theo họ tên hoặc mã */
  q?: string;
}

export function listStudentRows(db: DbOrTx, classId: number, opts: ListStudentsOptions = {}): StudentRow[] {
  const where = opts.status ? and(eq(students.classId, classId), eq(students.status, opts.status)) : eq(students.classId, classId);
  let rows = db.select().from(students).where(where).all();
  const q = opts.q?.trim();
  if (q) {
    const needle = removeDiacritics(q);
    rows = rows.filter((r) => removeDiacritics(r.fullName).includes(needle) || r.code.toLowerCase().includes(needle));
  }
  return sortStudentRows(rows);
}

export function listStudents(db: DbOrTx, classId: number, opts: ListStudentsOptions = {}): Student[] {
  return listStudentRows(db, classId, opts).map(toStudent);
}

export function getStudentRow(db: DbOrTx, id: number): StudentRow | undefined {
  return db.select().from(students).where(eq(students.id, id)).get();
}

export function requireStudentRow(db: DbOrTx, id: number | undefined): StudentRow {
  const row = id === undefined ? undefined : getStudentRow(db, id);
  if (!row) throw notFound('Học sinh');
  return row;
}

/** Phụ huynh của học sinh: phụ huynh chính trước, rồi theo id */
export function listGuardianRows(db: DbOrTx, studentId: number): GuardianRow[] {
  return db
    .select()
    .from(guardians)
    .where(eq(guardians.studentId, studentId))
    .orderBy(desc(guardians.isPrimary), asc(guardians.id))
    .all();
}

export function listGuardians(db: DbOrTx, studentId: number): Guardian[] {
  return listGuardianRows(db, studentId).map(toGuardian);
}

export function getGuardianRow(db: DbOrTx, id: number): GuardianRow | undefined {
  return db.select().from(guardians).where(eq(guardians.id, id)).get();
}

export function requireGuardianRow(db: DbOrTx, id: number | undefined): GuardianRow {
  const row = id === undefined ? undefined : getGuardianRow(db, id);
  if (!row) throw notFound('Phụ huynh');
  return row;
}

export function getStudentWithGuardians(db: DbOrTx, id: number): StudentWithGuardians | undefined {
  const row = getStudentRow(db, id);
  return row ? toStudentWithGuardians(row, listGuardianRows(db, id)) : undefined;
}

export function requireStudentWithGuardians(db: DbOrTx, id: number): StudentWithGuardians {
  const s = getStudentWithGuardians(db, id);
  if (!s) throw notFound('Học sinh');
  return s;
}

/** Phụ huynh của nhiều học sinh (một truy vấn), nhóm theo studentId */
export function guardiansByStudent(db: DbOrTx, classId: number): Map<number, GuardianRow[]> {
  const rows = db
    .select({ g: guardians })
    .from(guardians)
    .innerJoin(students, eq(students.id, guardians.studentId))
    .where(eq(students.classId, classId))
    .orderBy(desc(guardians.isPrimary), asc(guardians.id))
    .all();
  const map = new Map<number, GuardianRow[]>();
  for (const { g } of rows) {
    const list = map.get(g.studentId);
    if (list) list.push(g);
    else map.set(g.studentId, [g]);
  }
  return map;
}

// ---------- Mã học sinh / thứ tự ----------

export function findStudentByCode(db: DbOrTx, classId: number, code: string): StudentRow | undefined {
  return db
    .select()
    .from(students)
    .where(and(eq(students.classId, classId), eq(students.code, code)))
    .get();
}

/** Mã tự sinh dạng HS001 theo số thứ tự trong lớp (bỏ qua mã đã dùng) */
export function nextStudentCode(db: DbOrTx, classId: number): string {
  const total = db.select({ n: count() }).from(students).where(eq(students.classId, classId)).get()?.n ?? 0;
  const existing = new Set(
    db
      .select({ code: students.code })
      .from(students)
      .where(eq(students.classId, classId))
      .all()
      .map((r) => r.code),
  );
  let n = total + 1;
  for (;;) {
    const code = 'HS' + String(n).padStart(3, '0');
    if (!existing.has(code)) return code;
    n += 1;
  }
}

/** Mã phải duy nhất trong lớp (409 nếu trùng với học sinh khác) */
export function assertCodeAvailable(db: DbOrTx, classId: number, code: string, exceptId?: number): void {
  if (!code) return;
  const other = findStudentByCode(db, classId, code);
  if (other && other.id !== exceptId) throw conflict(`Mã học sinh "${code}" đã tồn tại trong lớp`, { code, studentId: other.id });
}

export function nextSortOrder(db: DbOrTx, classId: number): number {
  const m = db.select({ m: max(students.sortOrder) }).from(students).where(eq(students.classId, classId)).get()?.m;
  return (m ?? 0) + 1;
}

// ---------- Phụ huynh ----------

/**
 * Bảo đảm đúng 1 phụ huynh chính cho học sinh.
 * - `primaryId` cho trước → đặt nó là chính, bỏ cờ các phụ huynh khác.
 * - Không có phụ huynh chính (hoặc có nhiều) → giữ phụ huynh chính có id nhỏ nhất, nếu chưa có thì lấy phụ huynh đầu tiên.
 */
export function ensurePrimaryGuardian(db: DbOrTx, studentId: number, primaryId?: number): void {
  const rows = db.select().from(guardians).where(eq(guardians.studentId, studentId)).orderBy(asc(guardians.id)).all();
  if (rows.length === 0) return;
  let target = primaryId !== undefined && rows.some((r) => r.id === primaryId) ? primaryId : undefined;
  if (target === undefined) target = (rows.find((r) => r.isPrimary) ?? rows[0])!.id;
  for (const r of rows) {
    const want = r.id === target;
    if (r.isPrimary !== want) db.update(guardians).set({ isPrimary: want }).where(eq(guardians.id, r.id)).run();
  }
}

/** Chuẩn hoá dữ liệu phụ huynh trước khi lưu (SĐT về dạng 0xxxxxxxxx) */
export function guardianValues(input: GuardianInput): Omit<typeof guardians.$inferInsert, 'studentId' | 'id'> {
  return {
    name: input.name,
    relation: input.relation,
    phone: normalizePhoneVN(input.phone),
    zaloPhone: normalizePhoneVN(input.zaloPhone),
    zaloUserId: input.zaloUserId,
    isPrimary: input.isPrimary,
    notify: input.notify,
    note: input.note,
  };
}

/** Thêm một phụ huynh và cập nhật cờ chính */
export function insertGuardian(db: DbOrTx, studentId: number, input: GuardianInput): GuardianRow {
  const row = db
    .insert(guardians)
    .values({ studentId, ...guardianValues(input) })
    .returning()
    .get();
  ensurePrimaryGuardian(db, studentId, input.isPrimary ? row.id : undefined);
  touchStudent(db, studentId);
  return getGuardianRow(db, row.id) ?? row;
}

/** Thay toàn bộ phụ huynh của học sinh */
export function replaceGuardians(db: DbOrTx, studentId: number, inputs: GuardianInput[]): void {
  db.delete(guardians).where(eq(guardians.studentId, studentId)).run();
  let primaryId: number | undefined;
  for (const input of inputs) {
    const row = db
      .insert(guardians)
      .values({ studentId, ...guardianValues(input) })
      .returning()
      .get();
    if (input.isPrimary && primaryId === undefined) primaryId = row.id;
  }
  ensurePrimaryGuardian(db, studentId, primaryId);
}

export function touchStudent(db: DbOrTx, studentId: number): void {
  db.update(students).set({ updatedAt: nowIso() }).where(eq(students.id, studentId)).run();
}
