/**
 * Dịch vụ vi phạm – kỷ luật học sinh (TT19/2025) và danh mục lỗi; tổng hợp kỷ luật / điểm thi đua tuần
 * (điểm thi đua là thực tiễn nhà trường, không phải quy định của Bộ – xem docs/DESIGN.md mục 2.9).
 * Mọi hàm nhận `DbOrTx` để dùng được cả trong lẫn ngoài `db.transaction`.
 */
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, max, ne, or } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { commendations, students, violationTypes, violations } from '../db/schema';
import { badRequest, conflict, notFound } from '../lib/errors';
import { nowIso, removeDiacritics } from '../lib/util';
import { DEFAULT_VIOLATION_TYPES } from '../../shared/constants';
import { addDays, weekRange } from '../../shared/dates';
import type { ViolationInput, ViolationTypeInput } from '../../shared/schemas';
import type { DisciplineSummary, Measure, Severity, ThiDuaConfig, ViolationType, ViolationWithStudent } from '../../shared/types';
import { suggestMeasure, weeklyPoints, type PriorMeasure, type SuggestMeasureResult, type ThiDuaEntry } from '../../domain';
import { toViolationType, type StudentRow, type ViolationTypeRow } from './mappers';
import { getClassRow } from './classes';
import { applyDefaultViolationTypes } from './defaults';
import { toViolation } from './results';
import { sortStudentRows } from './students';

export type ViolationRow = typeof violations.$inferSelect;
export type ViolationInsert = typeof violations.$inferInsert;

// ---------- Học sinh thuộc lớp ----------

/**
 * Các học sinh phải thuộc lớp `classId` (400 nếu có id lạ hoặc khác lớp). Trả map id → row.
 * Dùng chung cho vi phạm, chuyên cần, khen thưởng.
 */
export function requireStudentsInClass(db: DbOrTx, classId: number, ids: ReadonlyArray<number>): Map<number, StudentRow> {
  const unique = [...new Set(ids)];
  const map = new Map<number, StudentRow>();
  if (unique.length === 0) return map;
  const rows = db
    .select()
    .from(students)
    .where(and(eq(students.classId, classId), inArray(students.id, unique)))
    .all();
  for (const r of rows) map.set(r.id, r);
  const foreign = unique.filter((id) => !map.has(id));
  if (foreign.length) throw badRequest('Có học sinh không thuộc lớp này', { studentIds: foreign });
  return map;
}

/** Lớp phải tồn tại khi được nhắc tới trong body (400, khác với 404 của tham số đường dẫn) */
export function assertClassExists(db: DbOrTx, classId: number): void {
  if (!getClassRow(db, classId)) throw badRequest('Lớp không tồn tại', { classId });
}

// ---------- Danh mục lỗi ----------

/** Điều kiện "cùng phạm vi": classId null = danh mục dùng chung */
function scopeWhere(classId: number | null) {
  return classId === null ? isNull(violationTypes.classId) : eq(violationTypes.classId, classId);
}

/**
 * Danh mục lỗi dùng được cho một lớp: bộ dùng chung (classId null) + bộ riêng của lớp;
 * `classId` null → chỉ bộ dùng chung. Sắp xếp sortOrder rồi id.
 */
export function listViolationTypesForClass(db: DbOrTx, classId: number | null): ViolationType[] {
  const where = classId === null ? isNull(violationTypes.classId) : or(isNull(violationTypes.classId), eq(violationTypes.classId, classId));
  return db
    .select()
    .from(violationTypes)
    .where(where)
    .orderBy(asc(violationTypes.sortOrder), asc(violationTypes.id))
    .all()
    .map(toViolationType);
}

export function getViolationTypeRow(db: DbOrTx, id: number): ViolationTypeRow | undefined {
  return db.select().from(violationTypes).where(eq(violationTypes.id, id)).get();
}

export function requireViolationTypeRow(db: DbOrTx, id: number): ViolationTypeRow {
  const row = getViolationTypeRow(db, id);
  if (!row) throw notFound('Loại lỗi');
  return row;
}

/** Mã lỗi phải duy nhất trong cùng phạm vi (dùng chung hoặc một lớp) – 409 nếu trùng */
export function assertViolationTypeCodeAvailable(db: DbOrTx, classId: number | null, code: string, exceptId?: number): void {
  const conds = [scopeWhere(classId), eq(violationTypes.code, code)];
  if (exceptId !== undefined) conds.push(ne(violationTypes.id, exceptId));
  const dup = db
    .select({ id: violationTypes.id })
    .from(violationTypes)
    .where(and(...conds))
    .get();
  if (dup) {
    const scope = classId === null ? 'danh mục dùng chung' : 'danh mục của lớp';
    throw conflict(`Mã lỗi "${code}" đã tồn tại trong ${scope}`, { code, typeId: dup.id, classId });
  }
}

export function nextViolationTypeSortOrder(db: DbOrTx, classId: number | null): number {
  const m = db.select({ m: max(violationTypes.sortOrder) }).from(violationTypes).where(scopeWhere(classId)).get()?.m;
  return (m ?? 0) + 1;
}

/** Thêm loại lỗi (mã viết hoa; sortOrder mặc định = cuối phạm vi) */
export function insertViolationType(db: DbOrTx, input: ViolationTypeInput): ViolationTypeRow {
  if (input.classId !== null) assertClassExists(db, input.classId);
  const code = input.code.toUpperCase();
  assertViolationTypeCodeAvailable(db, input.classId, code);
  return db
    .insert(violationTypes)
    .values({
      classId: input.classId,
      code,
      name: input.name,
      points: input.points,
      severity: input.severity,
      isActive: input.isActive,
      sortOrder: input.sortOrder ?? nextViolationTypeSortOrder(db, input.classId),
    })
    .returning()
    .get();
}

/** Cập nhật từng phần; đổi mã/phạm vi thì kiểm tra trùng trong phạm vi mới */
export function updateViolationType(db: DbOrTx, existing: ViolationTypeRow, patch: Partial<ViolationTypeInput>): ViolationTypeRow {
  const classId = patch.classId === undefined ? existing.classId : patch.classId;
  const code = patch.code === undefined ? existing.code : patch.code.toUpperCase();
  if (classId !== null && classId !== existing.classId) assertClassExists(db, classId);
  if (classId !== existing.classId || code !== existing.code) assertViolationTypeCodeAvailable(db, classId, code, existing.id);
  return (
    db
      .update(violationTypes)
      .set({ ...patch, classId, code })
      .where(eq(violationTypes.id, existing.id))
      .returning()
      .get() ?? existing
  );
}

/**
 * Thêm danh mục lỗi mẫu còn thiếu (idempotent theo `code`) cho phạm vi `classId`
 * (null = bộ dùng chung; số = bộ riêng của lớp, uỷ quyền cho `applyDefaultViolationTypes`).
 * Trả về danh sách như `listViolationTypesForClass(db, classId)`.
 */
export function applyDefaultViolationTypesScoped(db: DbOrTx, classId: number | null): ViolationType[] {
  if (classId !== null) {
    applyDefaultViolationTypes(db, classId);
    return listViolationTypesForClass(db, classId);
  }
  const existing = db.select().from(violationTypes).where(isNull(violationTypes.classId)).all();
  const codes = new Set(existing.map((v) => v.code));
  let sortOrder = existing.reduce((m, v) => Math.max(m, v.sortOrder), 0);
  for (const d of DEFAULT_VIOLATION_TYPES) {
    if (codes.has(d.code)) continue;
    sortOrder += 1;
    db.insert(violationTypes)
      .values({ classId: null, code: d.code, name: d.name, points: d.points, severity: d.severity, isActive: true, sortOrder })
      .run();
    codes.add(d.code);
  }
  return listViolationTypesForClass(db, null);
}

/** Loại lỗi dùng được cho lớp: thuộc bộ dùng chung hoặc của chính lớp đó (400 nếu không) */
export function requireUsableViolationType(db: DbOrTx, classId: number, typeId: number): ViolationTypeRow {
  const t = getViolationTypeRow(db, typeId);
  if (!t || (t.classId !== null && t.classId !== classId)) {
    throw badRequest('Loại lỗi không tồn tại hoặc không dùng được cho lớp này', { typeId });
  }
  return t;
}

// ---------- Vi phạm ----------

export interface ViolationListFilters {
  from?: string;
  to?: string;
  studentId?: number;
  severity?: Severity;
  /** 'none' = chưa áp dụng biện pháp */
  measure?: Measure | 'none';
  /** tìm không dấu theo nội dung, mô tả, tên học sinh, tên lỗi */
  q?: string;
}

/** Vi phạm của học sinh trong lớp kèm tên học sinh, tên lỗi; sắp xếp ngày giảm dần rồi id giảm dần */
export function listViolationsWithStudent(db: DbOrTx, classId: number, f: ViolationListFilters = {}): ViolationWithStudent[] {
  const conds = [eq(students.classId, classId)];
  if (f.from) conds.push(gte(violations.date, f.from));
  if (f.to) conds.push(lte(violations.date, f.to));
  if (f.studentId !== undefined) conds.push(eq(violations.studentId, f.studentId));
  if (f.severity) conds.push(eq(violations.severity, f.severity));
  if (f.measure === 'none') conds.push(isNull(violations.measure));
  else if (f.measure) conds.push(eq(violations.measure, f.measure));
  let rows = db
    .select({ v: violations, studentName: students.fullName, typeName: violationTypes.name })
    .from(violations)
    .innerJoin(students, eq(students.id, violations.studentId))
    .leftJoin(violationTypes, eq(violationTypes.id, violations.typeId))
    .where(and(...conds))
    .orderBy(desc(violations.date), desc(violations.id))
    .all();
  const q = f.q?.trim();
  if (q) {
    const needle = removeDiacritics(q);
    rows = rows.filter((r) => removeDiacritics(`${r.v.title} ${r.v.description} ${r.studentName} ${r.typeName ?? ''}`).includes(needle));
  }
  return rows.map((r) => ({ ...toViolation(r.v), studentName: r.studentName, typeName: r.typeName ?? null }));
}

export function getViolationRow(db: DbOrTx, id: number): ViolationRow | undefined {
  return db.select().from(violations).where(eq(violations.id, id)).get();
}

export function requireViolationRow(db: DbOrTx, id: number): ViolationRow {
  const row = getViolationRow(db, id);
  if (!row) throw notFound('Vi phạm');
  return row;
}

type ViolationValues = Omit<ViolationInsert, 'id' | 'studentId'>;

/**
 * Giá trị bản ghi từ dữ liệu nhập (chưa gắn học sinh):
 * - có `typeId` → loại lỗi phải dùng được cho lớp; điền `points`/`severity` từ loại lỗi khi body không gửi,
 *   `title` rỗng → tên lỗi;
 * - không có `typeId` → `title` bắt buộc (400); points mặc định 0, severity mặc định 'nhe'.
 */
export function resolveViolationValues(db: DbOrTx, classId: number, input: Omit<ViolationInput, 'studentId'>): ViolationValues {
  const type = input.typeId === null ? null : requireUsableViolationType(db, classId, input.typeId);
  const title = input.title || type?.name || '';
  if (!title) throw badRequest('Cần nhập nội dung vi phạm (title) khi không chọn loại lỗi', { path: 'title' });
  const now = nowIso();
  return {
    typeId: type?.id ?? null,
    date: input.date,
    title,
    description: input.description,
    points: input.points ?? type?.points ?? 0,
    severity: input.severity ?? type?.severity ?? 'nhe',
    measure: input.measure,
    measureBy: input.measureBy,
    measureNote: input.measureNote,
    supportActivities: input.supportActivities,
    reporter: input.reporter,
    parentNotifiedAt: input.parentNotifiedAt,
    familyConfirmedAt: input.familyConfirmedAt,
    completedAt: input.completedAt,
    createdAt: now,
    updatedAt: now,
  };
}

/** Ghi cùng một vi phạm cho một hoặc nhiều học sinh của lớp (trùng id được gộp). Trả về các row theo thứ tự studentIds. */
export function insertViolations(db: DbOrTx, classId: number, studentIds: ReadonlyArray<number>, input: Omit<ViolationInput, 'studentId'>): ViolationRow[] {
  requireStudentsInClass(db, classId, studentIds);
  const values = resolveViolationValues(db, classId, input);
  return [...new Set(studentIds)].map((studentId) =>
    db
      .insert(violations)
      .values({ ...values, studentId })
      .returning()
      .get(),
  );
}

/**
 * Cập nhật từng phần. Đổi `typeId` mà không gửi `points`/`severity` thì KHÔNG tự đổi (giữ nguyên giá trị cũ).
 * Nội dung (title) không được rỗng sau cập nhật: rỗng → lấy tên loại lỗi, không có loại lỗi → 400.
 */
export function updateViolation(db: DbOrTx, existing: ViolationRow, classId: number, patch: Partial<ViolationInput>): ViolationRow {
  const typeId = patch.typeId === undefined ? existing.typeId : patch.typeId;
  const type = typeId === null ? null : requireUsableViolationType(db, classId, typeId);
  if (patch.studentId !== undefined) requireStudentsInClass(db, classId, [patch.studentId]);
  const title = (patch.title === undefined ? existing.title : patch.title) || type?.name || '';
  if (!title) throw badRequest('Cần nhập nội dung vi phạm (title) khi không chọn loại lỗi', { path: 'title' });
  return (
    db
      .update(violations)
      .set({ ...patch, typeId, title, updatedAt: nowIso() })
      .where(eq(violations.id, existing.id))
      .returning()
      .get() ?? existing
  );
}

export function deleteViolation(db: DbOrTx, id: number): void {
  db.delete(violations).where(eq(violations.id, id)).run();
}

// ---------- Gợi ý biện pháp kỷ luật ----------

/** Các vi phạm trước đó của học sinh đã có biện pháp (bỏ qua `excludeId` – vi phạm đang sửa) */
export function priorMeasuresOf(db: DbOrTx, studentId: number, excludeId?: number): PriorMeasure[] {
  const conds = [eq(violations.studentId, studentId), isNotNull(violations.measure)];
  if (excludeId !== undefined) conds.push(ne(violations.id, excludeId));
  return db
    .select({ measure: violations.measure, date: violations.date, severity: violations.severity })
    .from(violations)
    .where(and(...conds))
    .all()
    .map((r) => ({ measure: r.measure ?? null, date: r.date, severity: r.severity }));
}

export interface SuggestMeasureForStudentArgs {
  studentId: number;
  severity: Severity;
  date: string;
  excludeId?: number;
}

/** Gợi ý biện pháp theo TT19/2025 Điều 15 từ lịch sử biện pháp của học sinh (cửa sổ 365 ngày) */
export function suggestMeasureForStudent(db: DbOrTx, args: SuggestMeasureForStudentArgs): SuggestMeasureResult {
  return suggestMeasure({
    severity: args.severity,
    date: args.date,
    priorMeasures: priorMeasuresOf(db, args.studentId, args.excludeId),
    windowDays: 365,
  });
}

// ---------- Tổng hợp kỷ luật / thi đua ----------

/** Giới hạn số tuần trong byWeek để tránh khoảng ngày vô lý */
const MAX_WEEKS = 200;

/**
 * Tổng hợp kỷ luật của lớp trong [from, to] (học sinh đang học):
 * - byStudent: điểm thi đua = basePoints − Σ điểm trừ + Σ điểm cộng, xếp hạng (domain `weeklyPoints`);
 * - byType: gộp theo loại lỗi (vi phạm không có loại lỗi gộp theo `title`), sắp theo điểm trừ rồi số lần;
 * - byWeek: từng tuần (mốc tuần thật theo `weekStartsOn`, không cắt theo from/to) nhưng chỉ đếm vi phạm trong [from, to].
 */
export function disciplineSummary(db: DbOrTx, classId: number, from: string, to: string, thiDua: ThiDuaConfig): DisciplineSummary {
  const studentRows = sortStudentRows(
    db
      .select()
      .from(students)
      .where(and(eq(students.classId, classId), eq(students.status, 'active')))
      .all(),
  );
  const ids = studentRows.map((s) => s.id);
  const vRows = ids.length
    ? db
        .select()
        .from(violations)
        .where(and(inArray(violations.studentId, ids), gte(violations.date, from), lte(violations.date, to)))
        .all()
    : [];
  const cRows = ids.length
    ? db
        .select()
        .from(commendations)
        .where(and(inArray(commendations.studentId, ids), gte(commendations.date, from), lte(commendations.date, to)))
        .all()
    : [];

  const entries: ThiDuaEntry[] = [
    ...vRows.map((v) => ({ studentId: v.studentId, date: v.date, points: v.points, kind: 'violation' as const })),
    ...cRows.map((c) => ({ studentId: c.studentId, date: c.date, points: c.points, kind: 'commendation' as const })),
  ];
  const byStudent: DisciplineSummary['byStudent'] = weeklyPoints(
    entries,
    studentRows.map((s) => ({ id: s.id, name: s.fullName })),
    from,
    to,
    thiDua.basePoints,
  ).map((r) => ({
    studentId: r.studentId,
    studentName: r.studentName,
    violations: r.violations,
    points: r.points,
    commendationPoints: r.commendationPoints,
    thiDuaPoints: r.thiDuaPoints,
    rank: r.rank,
  }));

  const typeIds = [...new Set(vRows.map((v) => v.typeId).filter((x): x is number => x !== null))];
  const typeNames = new Map<number, string>();
  if (typeIds.length) {
    for (const t of db.select({ id: violationTypes.id, name: violationTypes.name }).from(violationTypes).where(inArray(violationTypes.id, typeIds)).all()) {
      typeNames.set(t.id, t.name);
    }
  }
  const byTypeMap = new Map<string, DisciplineSummary['byType'][number]>();
  for (const v of vRows) {
    const key = v.typeId !== null ? `t:${v.typeId}` : `n:${v.title}`;
    const cur = byTypeMap.get(key);
    if (cur) {
      cur.count += 1;
      cur.points += v.points;
    } else {
      byTypeMap.set(key, { typeId: v.typeId, name: (v.typeId !== null && typeNames.get(v.typeId)) || v.title, count: 1, points: v.points });
    }
  }
  const byType = [...byTypeMap.values()].sort((a, b) => b.points - a.points || b.count - a.count || a.name.localeCompare(b.name, 'vi'));

  const byWeek: DisciplineSummary['byWeek'] = [];
  for (let weekStart = weekRange(from, thiDua.weekStartsOn).from; weekStart <= to && byWeek.length < MAX_WEEKS; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 6);
    const inWeek = vRows.filter((v) => v.date >= weekStart && v.date <= weekEnd);
    byWeek.push({ weekStart, weekEnd, violations: inWeek.length, points: inWeek.reduce((s, v) => s + v.points, 0) });
  }

  return { from, to, byStudent, byType, byWeek };
}
