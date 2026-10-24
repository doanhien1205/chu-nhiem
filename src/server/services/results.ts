/**
 * Dịch vụ "kết quả": nạp dữ liệu của một lớp từ DB và chạy engine TT22 (src/domain)
 * để có kết quả học tập, rèn luyện, khen thưởng, lên lớp cho từng học sinh.
 * Dùng chung cho: bảng điểm tổng hợp, tổng hợp cuối kì, phiếu liên lạc, cảnh báo, dashboard.
 */
import { eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import {
  attendance,
  commendations,
  conductAssessments,
  retests,
  scoreRecords,
  students,
  subjects,
  violations,
} from '../db/schema';
import {
  computeStudentAcademics,
  conductFinal,
  conductYear,
  evaluatePromotion,
  rewardTitle,
  type PromotionSubjectInput,
  type StudentAcademics,
} from '../../domain';
import type {
  AttendanceRecord,
  ClassInfo,
  Commendation,
  ConductAssessment,
  ConductResult,
  Period,
  PromotionResult,
  Retest,
  RewardTitle,
  ScoreRecord,
  Student,
  Subject,
  Violation,
} from '../../shared/types';
import { semesterOfDate } from '../../shared/dates';
import {
  toAttendanceRecord,
  toCommendation,
  toConductAssessment,
  toRetest,
  toScoreRecord,
  toStudent,
  toSubject,
  type ViolationTypeRow,
} from './mappers';
import { requireClassRow } from './classes';
import { toClassInfo } from './mappers';
import { sortStudentRows } from './students';
import { violationTypes } from '../db/schema';

export interface AbsenceSummary {
  total: number;
  excused: number;
  unexcused: number;
  bySemester: Record<'1' | '2', number>;
}

export interface StudentResults {
  student: Student;
  academics: StudentAcademics;
  conductRows: { hk1: ConductAssessment | null; hk2: ConductAssessment | null; summer: ConductAssessment | null };
  conduct: ConductResult;
  absences: AbsenceSummary;
  violations: Violation[];
  commendations: Commendation[];
  reward: RewardTitle | null;
  promotion: PromotionResult;
}

export interface ClassResults {
  classInfo: ClassInfo;
  subjects: Subject[];
  /** môn đang hoạt động (isActive) – dùng cho bảng/tính toán */
  activeSubjects: Subject[];
  students: Student[];
  records: ScoreRecord[];
  retests: Retest[];
  attendance: AttendanceRecord[];
  violations: Violation[];
  commendations: Commendation[];
  violationTypes: ViolationTypeRow[];
  byStudent: Map<number, StudentResults>;
}

export interface LoadClassResultsOptions {
  /** mặc định chỉ học sinh 'active'; true = tất cả */
  includeInactive?: boolean;
  /** chỉ tính cho các học sinh này */
  studentIds?: number[];
  /** giới hạn buổi nghỉ để xét lên lớp (mặc định 45) */
  absenceLimit?: number;
}

/** Chuyển row vi phạm → kiểu shared (có đủ cột TT19/2025) */
export function toViolation(r: typeof violations.$inferSelect): Violation {
  return {
    id: r.id,
    studentId: r.studentId,
    typeId: r.typeId ?? null,
    date: r.date,
    title: r.title,
    description: r.description,
    points: r.points,
    severity: r.severity,
    measure: r.measure ?? null,
    measureBy: r.measureBy,
    measureNote: r.measureNote,
    supportActivities: r.supportActivities,
    reporter: r.reporter,
    parentNotifiedAt: r.parentNotifiedAt ?? null,
    familyConfirmedAt: r.familyConfirmedAt ?? null,
    completedAt: r.completedAt ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

/** Tổng hợp buổi nghỉ của một học sinh (1 bản ghi = 1 buổi) */
export function summarizeAbsences(rows: ReadonlyArray<AttendanceRecord>, classInfo: ClassInfo): AbsenceSummary {
  const s: AbsenceSummary = { total: 0, excused: 0, unexcused: 0, bySemester: { '1': 0, '2': 0 } };
  for (const r of rows) {
    s.total++;
    if (r.kind === 'co_phep') s.excused++;
    else s.unexcused++;
    s.bySemester[String(semesterOfDate(classInfo, r.date)) as '1' | '2']++;
  }
  return s;
}

function groupBy<T>(rows: ReadonlyArray<T>, key: (r: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const r of rows) {
    const k = key(r);
    const arr = m.get(k);
    if (arr) arr.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/** Tính toàn bộ kết quả cho một học sinh từ dữ liệu đã nạp */
export function computeStudentResults(args: {
  classInfo: ClassInfo;
  student: Student;
  subjects: ReadonlyArray<Subject>;
  records: ReadonlyArray<ScoreRecord>;
  retests: ReadonlyArray<Retest>;
  conductRows: ReadonlyArray<ConductAssessment>;
  attendance: ReadonlyArray<AttendanceRecord>;
  violations: ReadonlyArray<Violation>;
  commendations: ReadonlyArray<Commendation>;
  absenceLimit?: number;
}): StudentResults {
  const { student } = args;
  const academics = computeStudentAcademics({
    subjects: args.subjects,
    records: args.records,
    retests: args.retests,
    exemptSubjectCodes: student.exemptSubjectCodes,
    studentId: student.id,
  });
  const find = (sem: number) => args.conductRows.find((c) => c.semester === sem) ?? null;
  const conductRows = { hk1: find(1), hk2: find(2), summer: find(0) };
  const year = conductYear(conductRows.hk1?.level ?? null, conductRows.hk2?.level ?? null);
  const final = conductFinal(year, conductRows.summer?.level ?? null);
  const conduct: ConductResult = {
    hk1: conductRows.hk1?.level ?? null,
    hk2: conductRows.hk2?.level ?? null,
    summer: conductRows.summer?.level ?? null,
    year,
    final,
  };
  const absences = summarizeAbsences(args.attendance, args.classInfo);
  const yearScoreValues = academics.year
    .filter((y) => y.kind === 'score')
    .map((y) => (typeof y.year === 'number' ? y.year : null));
  const reward = rewardTitle(academics.academic.year.level, final, yearScoreValues);
  const promotionSubjects: PromotionSubjectInput[] = academics.year.map((y) => ({
    subjectId: y.subjectId,
    name: y.name,
    kind: y.kind,
    value: y.year,
    yearBeforeRetest: y.yearBeforeRetest,
    retest: y.retest,
  }));
  const promotion = evaluatePromotion({
    academicYear: academics.academic.year.level,
    conductFinal: final,
    conductSummer: conduct.summer,
    absences: absences.total,
    yearSubjects: promotionSubjects,
    absenceLimit: args.absenceLimit,
  });
  return {
    student,
    academics,
    conductRows,
    conduct,
    absences,
    violations: [...args.violations],
    commendations: [...args.commendations],
    reward,
    promotion,
  };
}

/** Nạp toàn bộ dữ liệu của lớp và tính kết quả cho từng học sinh */
export function loadClassResults(db: DbOrTx, classId: number, opts: LoadClassResultsOptions = {}): ClassResults {
  const classInfo = toClassInfo(requireClassRow(db, classId));
  const subjectRows = db.select().from(subjects).where(eq(subjects.classId, classId)).orderBy(subjects.sortOrder, subjects.id).all();
  const allSubjects = subjectRows.map(toSubject);
  const activeSubjects = allSubjects.filter((s) => s.isActive);

  let studentRows = sortStudentRows(db.select().from(students).where(eq(students.classId, classId)).all());
  if (!opts.includeInactive) studentRows = studentRows.filter((s) => s.status === 'active');
  if (opts.studentIds) {
    const set = new Set(opts.studentIds);
    studentRows = studentRows.filter((s) => set.has(s.id));
  }
  const studentList = studentRows.map(toStudent);
  const ids = studentList.map((s) => s.id);
  const empty: ClassResults = {
    classInfo,
    subjects: allSubjects,
    activeSubjects,
    students: studentList,
    records: [],
    retests: [],
    attendance: [],
    violations: [],
    commendations: [],
    violationTypes: db.select().from(violationTypes).all(),
    byStudent: new Map(),
  };
  if (ids.length === 0) return empty;

  const recordRows = db.select().from(scoreRecords).where(inArray(scoreRecords.studentId, ids)).all().map(toScoreRecord);
  const retestRows = db.select().from(retests).where(inArray(retests.studentId, ids)).all().map(toRetest);
  const conductRowsAll = db.select().from(conductAssessments).where(inArray(conductAssessments.studentId, ids)).all().map(toConductAssessment);
  const attendanceRows = db.select().from(attendance).where(inArray(attendance.studentId, ids)).all().map(toAttendanceRecord);
  const violationRows = db.select().from(violations).where(inArray(violations.studentId, ids)).all().map(toViolation);
  const commendationRows = db.select().from(commendations).where(inArray(commendations.studentId, ids)).all().map(toCommendation);

  const recBy = groupBy(recordRows, (r) => r.studentId);
  const retBy = groupBy(retestRows, (r) => r.studentId);
  const conBy = groupBy(conductRowsAll, (r) => r.studentId);
  const attBy = groupBy(attendanceRows, (r) => r.studentId);
  const vioBy = groupBy(violationRows, (r) => r.studentId);
  const comBy = groupBy(commendationRows, (r) => r.studentId);

  const byStudent = new Map<number, StudentResults>();
  for (const st of studentList) {
    byStudent.set(
      st.id,
      computeStudentResults({
        classInfo,
        student: st,
        subjects: activeSubjects,
        records: recBy.get(st.id) ?? [],
        retests: retBy.get(st.id) ?? [],
        conductRows: conBy.get(st.id) ?? [],
        attendance: attBy.get(st.id) ?? [],
        violations: vioBy.get(st.id) ?? [],
        commendations: comBy.get(st.id) ?? [],
        absenceLimit: opts.absenceLimit,
      }),
    );
  }
  return {
    ...empty,
    records: recordRows,
    retests: retestRows,
    attendance: attendanceRows,
    violations: violationRows,
    commendations: commendationRows,
    byStudent,
  };
}

/** Nạp và tính kết quả cho một học sinh (kể cả đã chuyển/thôi học) */
export function loadStudentResults(db: DbOrTx, studentId: number, opts: { absenceLimit?: number } = {}): StudentResults | undefined {
  const row = db.select().from(students).where(eq(students.id, studentId)).get();
  if (!row) return undefined;
  const res = loadClassResults(db, row.classId, { includeInactive: true, studentIds: [studentId], absenceLimit: opts.absenceLimit });
  return res.byStudent.get(studentId);
}

/** Giá trị kết quả của một môn theo kì (ĐTB hoặc Đ/CĐ) từ StudentAcademics */
export function subjectValueForPeriod(a: StudentAcademics, subjectId: number, period: Period) {
  if (period === 'year') return a.year.find((y) => y.subjectId === subjectId)?.year ?? null;
  const sem = period === 'hk1' ? '1' : '2';
  const r = a.semesters[sem].find((s) => s.subjectId === subjectId);
  if (!r) return null;
  return r.kind === 'score' ? r.average : r.level;
}

/** Điều kiện lọc bản ghi theo học sinh + khoảng ngày (tiện cho route) */
export function dateRangeFilter<T extends { date: string }>(rows: ReadonlyArray<T>, from?: string, to?: string): T[] {
  return rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
}

