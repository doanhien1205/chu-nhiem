/**
 * Dịch vụ khen thưởng học sinh (TT19/2025 Điều 5: tuyên dương trước lớp/trường, giấy khen, thư khen, khác)
 * kèm điểm cộng thi đua (thực tiễn nhà trường).
 */
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { commendations, students } from '../db/schema';
import { notFound } from '../lib/errors';
import { DEFAULT_COMMENDATION_POINTS } from '../../shared/constants';
import type { CommendationInput } from '../../shared/schemas';
import type { Commendation, CommendationKind } from '../../shared/types';
import { toCommendation, type CommendationRow } from './mappers';
import { requireStudentsInClass } from './violations';

export interface CommendationFilters {
  studentId?: number;
  from?: string;
  to?: string;
}

/** Khen thưởng của học sinh trong lớp; sắp xếp ngày giảm dần rồi id giảm dần */
export function listCommendations(db: DbOrTx, classId: number, f: CommendationFilters = {}): Commendation[] {
  const conds = [eq(students.classId, classId)];
  if (f.studentId !== undefined) conds.push(eq(commendations.studentId, f.studentId));
  if (f.from) conds.push(gte(commendations.date, f.from));
  if (f.to) conds.push(lte(commendations.date, f.to));
  return db
    .select({ c: commendations })
    .from(commendations)
    .innerJoin(students, eq(students.id, commendations.studentId))
    .where(and(...conds))
    .orderBy(desc(commendations.date), desc(commendations.id))
    .all()
    .map((r) => toCommendation(r.c));
}

/** Khen thưởng của nhiều học sinh (dùng cho tổng hợp) */
export function listCommendationsOfStudents(db: DbOrTx, studentIds: ReadonlyArray<number>): CommendationRow[] {
  if (studentIds.length === 0) return [];
  return db.select().from(commendations).where(inArray(commendations.studentId, [...studentIds])).all();
}

export function getCommendationRow(db: DbOrTx, id: number): CommendationRow | undefined {
  return db.select().from(commendations).where(eq(commendations.id, id)).get();
}

export function requireCommendationRow(db: DbOrTx, id: number): CommendationRow {
  const row = getCommendationRow(db, id);
  if (!row) throw notFound('Khen thưởng');
  return row;
}

/** Điểm cộng: giá trị gửi lên, hoặc mặc định theo hình thức khi body không có `points` */
export function resolveCommendationPoints(kind: CommendationKind, points: number | undefined): number {
  return points ?? DEFAULT_COMMENDATION_POINTS[kind];
}

/** Thêm khen thưởng cho học sinh của lớp (400 nếu học sinh không thuộc lớp) */
export function insertCommendation(db: DbOrTx, classId: number, input: CommendationInput): CommendationRow {
  requireStudentsInClass(db, classId, [input.studentId]);
  return db
    .insert(commendations)
    .values({ studentId: input.studentId, date: input.date, kind: input.kind, title: input.title, points: input.points, note: input.note })
    .returning()
    .get();
}

/** Cập nhật từng phần; đổi `kind` mà không gửi `points` thì giữ điểm cũ */
export function updateCommendation(db: DbOrTx, existing: CommendationRow, classId: number, patch: Partial<CommendationInput>): CommendationRow {
  if (patch.studentId !== undefined) requireStudentsInClass(db, classId, [patch.studentId]);
  return db.update(commendations).set(patch).where(eq(commendations.id, existing.id)).returning().get() ?? existing;
}

export function deleteCommendation(db: DbOrTx, id: number): void {
  db.delete(commendations).where(eq(commendations.id, id)).run();
}
