import { asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { subjects, violationTypes } from '../db/schema';
import {
  DEFAULT_VIOLATION_TYPES,
  TX_COUNT_COMMENT_SUBJECT,
  defaultSubjectsForGrade,
  txCountForScoreSubject,
} from '../../shared/constants';
import type { Subject, SubjectKind, ViolationType } from '../../shared/types';
import { toSubject, toViolationType } from './mappers';

/** Số ĐĐGtx/học kì mặc định theo hình thức đánh giá và số tiết/năm (TT22 Điều 6) */
export function defaultTxCount(kind: SubjectKind, periodsPerYear: number): number {
  return kind === 'score' ? txCountForScoreSubject(periodsPerYear) : TX_COUNT_COMMENT_SUBJECT;
}

/** Danh sách môn của lớp theo sortOrder */
export function listSubjects(db: DbOrTx, classId: number): Subject[] {
  return db
    .select()
    .from(subjects)
    .where(eq(subjects.classId, classId))
    .orderBy(asc(subjects.sortOrder), asc(subjects.id))
    .all()
    .map(toSubject);
}

/**
 * Thêm các môn mặc định THCS (theo khối) còn thiếu cho lớp – idempotent theo `code`,
 * không sửa/xoá môn đã có. Trả về toàn bộ môn của lớp.
 */
export function applyDefaultSubjects(db: DbOrTx, classId: number, grade: number): Subject[] {
  const existing = db.select().from(subjects).where(eq(subjects.classId, classId)).all();
  const codes = new Set(existing.map((s) => s.code));
  let sortOrder = existing.reduce((m, s) => Math.max(m, s.sortOrder), 0);
  for (const d of defaultSubjectsForGrade(grade)) {
    if (codes.has(d.code)) continue;
    sortOrder += 1;
    db.insert(subjects)
      .values({
        classId,
        code: d.code,
        name: d.name,
        shortName: d.shortName,
        kind: d.kind,
        periodsPerYear: d.periodsPerYear,
        txCount: defaultTxCount(d.kind, d.periodsPerYear),
        groupCode: d.groupCode ?? null,
        sortOrder,
        isActive: true,
      })
      .run();
    codes.add(d.code);
  }
  return listSubjects(db, classId);
}

/** Danh mục lỗi riêng của lớp (classId) theo sortOrder */
export function listViolationTypes(db: DbOrTx, classId: number): ViolationType[] {
  return db
    .select()
    .from(violationTypes)
    .where(eq(violationTypes.classId, classId))
    .orderBy(asc(violationTypes.sortOrder), asc(violationTypes.id))
    .all()
    .map(toViolationType);
}

/** Thêm danh mục lỗi mẫu còn thiếu cho lớp – idempotent theo `code`. Trả về toàn bộ danh mục của lớp. */
export function applyDefaultViolationTypes(db: DbOrTx, classId: number): ViolationType[] {
  const existing = db.select().from(violationTypes).where(eq(violationTypes.classId, classId)).all();
  const codes = new Set(existing.map((v) => v.code));
  let sortOrder = existing.reduce((m, v) => Math.max(m, v.sortOrder), 0);
  for (const d of DEFAULT_VIOLATION_TYPES) {
    if (codes.has(d.code)) continue;
    sortOrder += 1;
    db.insert(violationTypes)
      .values({ classId, code: d.code, name: d.name, points: d.points, severity: d.severity, isActive: true, sortOrder })
      .run();
    codes.add(d.code);
  }
  return listViolationTypes(db, classId);
}
