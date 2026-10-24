/**
 * Dịch vụ điểm số: bảng điểm theo môn/học kì (ScoreSheet), upsert điểm hàng loạt,
 * tổng quan điểm của một học sinh (StudentScoreOverview) và kiểm tra lại trong hè (retests).
 */
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../lib/db';
import { retests, scoreRecords, subjects } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { nowIso } from '../lib/util';
import { buildSubjectSemesterResult, divideRoundHalfUp1, gteTenths, ltTenths, toTenths } from '../../domain';
import type { retestEntrySchema } from '../../shared/schemas';
import type {
  CommentLevel,
  Retest,
  ScoreEntry,
  ScoreKind,
  ScoreRecord,
  ScoreSheet,
  ScoreSheetRow,
  Semester,
  Student,
  StudentScoreOverview,
  Subject,
} from '../../shared/types';
import { toRetest, toScoreRecord, toStudent, toSubject } from './mappers';
import { listSubjects } from './defaults';
import { loadClassResults } from './results';
import { getStudentRow, listStudentRows } from './students';

export type RetestEntry = z.infer<typeof retestEntrySchema>;
export type RetestWithNames = Retest & { studentName: string; subjectName: string };

export interface StudentListOptions {
  /** mặc định chỉ học sinh đang học; true = tất cả */
  includeInactive?: boolean;
}

// ---------- Tra cứu ----------

/** Môn học thuộc lớp; 404 nếu không có hoặc thuộc lớp khác */
export function requireClassSubject(db: DbOrTx, classId: number, subjectId: number | undefined): Subject {
  const row =
    subjectId === undefined
      ? undefined
      : db
          .select()
          .from(subjects)
          .where(and(eq(subjects.id, subjectId), eq(subjects.classId, classId)))
          .get();
  if (!row) throw notFound('Môn học');
  return toSubject(row);
}

/** Học sinh của lớp theo thứ tự hiển thị (sortStudentRows) */
export function listClassStudents(db: DbOrTx, classId: number, opts: StudentListOptions = {}): Student[] {
  return listStudentRows(db, classId, opts.includeInactive ? {} : { status: 'active' }).map(toStudent);
}

/** Học sinh được miễn môn (so khớp mã môn, không phân biệt hoa thường) */
export function isExempt(student: Pick<Student, 'exemptSubjectCodes'>, subject: Pick<Subject, 'code'>): boolean {
  const code = subject.code.trim().toUpperCase();
  return student.exemptSubjectCodes.some((c) => c.trim().toUpperCase() === code);
}

function groupByStudent<T extends { studentId: number }>(rows: ReadonlyArray<T>): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const list = m.get(r.studentId);
    if (list) list.push(r);
    else m.set(r.studentId, [r]);
  }
  return m;
}

// ---------- Bảng điểm ----------

/** Thống kê bảng điểm: số HS có kết quả, ĐTB của các ĐTBmhk (1 chữ số thập phân), số HS < 5,0 và ≥ 8,0 */
export function sheetStats(rows: ReadonlyArray<ScoreSheetRow>): ScoreSheet['stats'] {
  const averages = rows.map((r) => r.average).filter((v): v is number => v !== null);
  const sumTenths = averages.reduce((s, v) => s + toTenths(v), 0);
  return {
    count: rows.filter((r) => r.average !== null || r.level !== null).length,
    averageOfAverages: averages.length > 0 ? divideRoundHalfUp1(sumTenths, averages.length) : null,
    below5: averages.filter((v) => ltTenths(v, 5)).length,
    ge8: averages.filter((v) => gteTenths(v, 8)).length,
  };
}

/** Bảng điểm một môn/học kì của lớp: hàng theo học sinh, cột tx1..N/gk/ck, ĐTBmhk hoặc Đ/CĐ, cờ thiếu điểm */
export function buildScoreSheet(db: DbOrTx, classId: number, subject: Subject, semester: Semester, opts: StudentListOptions = {}): ScoreSheet {
  const studentList = listClassStudents(db, classId, opts);
  const ids = studentList.map((s) => s.id);
  const records: ScoreRecord[] =
    ids.length === 0
      ? []
      : db
          .select()
          .from(scoreRecords)
          .where(and(eq(scoreRecords.subjectId, subject.id), eq(scoreRecords.semester, semester), inArray(scoreRecords.studentId, ids)))
          .all()
          .map(toScoreRecord);
  const byStudent = groupByStudent(records);
  const rows: ScoreSheetRow[] = studentList.map((s) => {
    const r = buildSubjectSemesterResult(subject, semester, byStudent.get(s.id) ?? []);
    return {
      studentId: s.id,
      studentCode: s.code,
      studentName: s.fullName,
      exempt: isExempt(s, subject),
      tx: r.tx,
      gk: r.gk,
      ck: r.ck,
      average: r.average,
      level: r.level,
      complete: r.complete,
      missing: r.missing,
    };
  });
  return { subject, semester, rows, stats: sheetStats(rows) };
}

// ---------- Kiểm tra dữ liệu nhập ----------

interface ClassLookup {
  studentIds: Set<number>;
  subjectsById: Map<number, Subject>;
}

function loadClassLookup(db: DbOrTx, classId: number): ClassLookup {
  return {
    studentIds: new Set(listStudentRows(db, classId).map((s) => s.id)),
    subjectsById: new Map(listSubjects(db, classId).map((s) => [s.id, s])),
  };
}

type ValueLevel = { value?: number | null; level?: CommentLevel | null };

/** value và level cùng null/undefined → yêu cầu xoá */
export function isDeleteEntry(e: ValueLevel): boolean {
  return (e.value === null || e.value === undefined) && (e.level === null || e.level === undefined);
}

/** Môn điểm số chỉ nhận `value`, môn nhận xét chỉ nhận `level` */
function valueKindError(subject: Subject, e: ValueLevel): string | null {
  const hasValue = e.value !== null && e.value !== undefined;
  const hasLevel = e.level !== null && e.level !== undefined;
  if (subject.kind === 'score') {
    if (hasLevel) return `Môn "${subject.name}" đánh giá bằng điểm số: chỉ nhập điểm (value), không nhập Đ/CĐ (level)`;
  } else if (hasValue) {
    return `Môn "${subject.name}" đánh giá bằng nhận xét: chỉ nhập Đ/CĐ (level), không nhập điểm (value)`;
  }
  return null;
}

/** tx: seq 1..txCount; gk/ck: seq = 1 */
function kindSeqError(subject: Subject, kind: ScoreKind, seq: number): string | null {
  if (kind === 'tx') {
    if (seq < 1 || seq > subject.txCount) return `Môn "${subject.name}" chỉ có ${subject.txCount} ĐĐGtx mỗi học kì (seq ${seq} không hợp lệ)`;
    return null;
  }
  return seq === 1 ? null : `ĐĐG${kind} chỉ có một lần mỗi học kì (seq phải là 1)`;
}

export interface EntryError {
  index: number;
  studentId: number;
  subjectId: number;
  message: string;
}

function entryBaseError(lookup: ClassLookup, e: { studentId: number; subjectId: number }): { subject?: Subject; message?: string } {
  if (!lookup.studentIds.has(e.studentId)) return { message: `Học sinh #${e.studentId} không thuộc lớp này` };
  const subject = lookup.subjectsById.get(e.subjectId);
  if (!subject) return { message: `Môn học #${e.subjectId} không thuộc lớp này` };
  return { subject };
}

// ---------- Upsert điểm ----------

export interface SaveResult {
  saved: number;
  deleted: number;
}

/**
 * Upsert hàng loạt điểm của lớp (gọi trong transaction). Kiểm tra toàn bộ trước khi ghi: học sinh/môn thuộc lớp,
 * loại giá trị theo hình thức đánh giá, kind/seq hợp lệ → 400 kèm `details.errors`. value & level cùng null → xoá ô.
 */
export function saveScores(db: DbOrTx, classId: number, entries: ReadonlyArray<ScoreEntry>): SaveResult {
  const lookup = loadClassLookup(db, classId);
  const errors: EntryError[] = [];
  entries.forEach((e, index) => {
    const base = entryBaseError(lookup, e);
    let message = base.message ?? null;
    if (!message && base.subject) message = kindSeqError(base.subject, e.kind, e.seq);
    if (!message && base.subject && !isDeleteEntry(e)) message = valueKindError(base.subject, e);
    if (message) errors.push({ index, studentId: e.studentId, subjectId: e.subjectId, message });
  });
  if (errors.length > 0) throw badRequest('Có ô điểm không hợp lệ', { errors });

  const now = nowIso();
  let saved = 0;
  let deleted = 0;
  for (const e of entries) {
    const where = and(
      eq(scoreRecords.studentId, e.studentId),
      eq(scoreRecords.subjectId, e.subjectId),
      eq(scoreRecords.semester, e.semester),
      eq(scoreRecords.kind, e.kind),
      eq(scoreRecords.seq, e.seq),
    );
    if (isDeleteEntry(e)) {
      deleted += db.delete(scoreRecords).where(where).run().changes;
      continue;
    }
    const value = e.value ?? null;
    const level = e.level ?? null;
    db.insert(scoreRecords)
      .values({
        studentId: e.studentId,
        subjectId: e.subjectId,
        semester: e.semester,
        kind: e.kind,
        seq: e.seq,
        value,
        level,
        note: e.note ?? '',
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [scoreRecords.studentId, scoreRecords.subjectId, scoreRecords.semester, scoreRecords.kind, scoreRecords.seq],
        set: { value, level, note: e.note, updatedAt: now },
      })
      .run();
    saved += 1;
  }
  return { saved, deleted };
}

/** Nếu mọi entry cùng một môn và một học kì → trả {subjectId, semester} để dựng lại bảng điểm */
export function singleSheetKey(entries: ReadonlyArray<Pick<ScoreEntry, 'subjectId' | 'semester'>>): { subjectId: number; semester: Semester } | null {
  const first = entries[0];
  if (!first) return null;
  return entries.every((e) => e.subjectId === first.subjectId && e.semester === first.semester)
    ? { subjectId: first.subjectId, semester: first.semester }
    : null;
}

// ---------- Tổng quan điểm của một học sinh ----------

/** Mọi môn đang hoạt động, 2 học kì, cả năm, mức học tập 3 kì; undefined nếu không có học sinh */
export function getStudentScoreOverview(db: DbOrTx, studentId: number): StudentScoreOverview | undefined {
  const row = getStudentRow(db, studentId);
  if (!row) return undefined;
  const res = loadClassResults(db, row.classId, { includeInactive: true, studentIds: [studentId] });
  const sr = res.byStudent.get(studentId);
  if (!sr) return undefined;
  return {
    student: sr.student,
    subjects: res.activeSubjects,
    semesters: sr.academics.semesters,
    year: sr.academics.year,
    academic: sr.academics.academic,
  };
}

// ---------- Kiểm tra lại trong hè ----------

/** Kiểm tra lại của lớp kèm tên học sinh/môn, theo thứ tự học sinh rồi thứ tự môn */
export function listRetests(db: DbOrTx, classId: number, opts: StudentListOptions = {}): RetestWithNames[] {
  const studentList = listClassStudents(db, classId, opts);
  const subjectList = listSubjects(db, classId);
  if (studentList.length === 0) return [];
  const studentIndex = new Map(studentList.map((s, i) => [s.id, i]));
  const subjectIndex = new Map(subjectList.map((s, i) => [s.id, i]));
  const subjectName = new Map(subjectList.map((s) => [s.id, s.name]));
  const studentName = new Map(studentList.map((s) => [s.id, s.fullName]));
  return db
    .select()
    .from(retests)
    .where(inArray(retests.studentId, [...studentIndex.keys()]))
    .all()
    .map((r) => ({ ...toRetest(r), studentName: studentName.get(r.studentId) ?? '', subjectName: subjectName.get(r.subjectId) ?? '' }))
    .sort(
      (a, b) =>
        (studentIndex.get(a.studentId) ?? 0) - (studentIndex.get(b.studentId) ?? 0) ||
        (subjectIndex.get(a.subjectId) ?? 0) - (subjectIndex.get(b.subjectId) ?? 0) ||
        a.id - b.id,
    );
}

/** Upsert kiểm tra lại (UNIQUE studentId+subjectId); value & level cùng null → xoá. Gọi trong transaction. */
export function saveRetests(db: DbOrTx, classId: number, entries: ReadonlyArray<RetestEntry>): SaveResult {
  const lookup = loadClassLookup(db, classId);
  const errors: EntryError[] = [];
  entries.forEach((e, index) => {
    const base = entryBaseError(lookup, e);
    let message = base.message ?? null;
    if (!message && base.subject && !isDeleteEntry(e)) message = valueKindError(base.subject, e);
    if (message) errors.push({ index, studentId: e.studentId, subjectId: e.subjectId, message });
  });
  if (errors.length > 0) throw badRequest('Có kết quả kiểm tra lại không hợp lệ', { errors });

  let saved = 0;
  let deleted = 0;
  for (const e of entries) {
    const where = and(eq(retests.studentId, e.studentId), eq(retests.subjectId, e.subjectId));
    if (isDeleteEntry(e)) {
      deleted += db.delete(retests).where(where).run().changes;
      continue;
    }
    const value = e.value ?? null;
    const level = e.level ?? null;
    db.insert(retests)
      .values({ studentId: e.studentId, subjectId: e.subjectId, value, level, date: e.date ?? null, note: e.note ?? '' })
      .onConflictDoUpdate({
        target: [retests.studentId, retests.subjectId],
        set: { value, level, date: e.date, note: e.note },
      })
      .run();
    saved += 1;
  }
  return { saved, deleted };
}
