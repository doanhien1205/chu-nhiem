/**
 * Dịch vụ chuyên cần (nghỉ học có phép / không phép).
 *
 * Đơn vị đếm là "buổi" = 1 bản ghi `attendance` (UNIQUE theo học sinh, ngày, buổi sáng/chiều).
 * TT22/2021 Điều 12 khoản 1c tính nghỉ học "theo kế hoạch giáo dục 01 buổi/ngày" (tối đa 45 buổi/năm,
 * có phép và không phép đều tính). Vì vậy trường học 1 buổi/ngày chỉ nên ghi MỘT session mỗi ngày
 * (thường là 'sang'); nếu ghi cả 'sang' và 'chieu' cùng ngày thì sẽ tính thành 2 buổi.
 */
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { DbOrTx } from '../lib/db';
import { attendance, students } from '../db/schema';
import { nowIso } from '../lib/util';
import type { AttendanceKind, AttendanceRecord, AttendanceSession, AttendanceSummaryRow } from '../../shared/types';
import { toAttendanceRecord, toClassInfo, type ClassRow } from './mappers';
import { summarizeAbsences } from './results';
import { compareVietnameseName, sortStudentRows } from './students';
import { requireStudentsInClass } from './violations';

export interface AttendanceFilters {
  from?: string;
  to?: string;
  studentId?: number;
}

/** Bản ghi nghỉ của học sinh trong lớp; sắp xếp ngày, học sinh, buổi (sáng trước chiều), id */
export function listAttendance(db: DbOrTx, classId: number, f: AttendanceFilters = {}): AttendanceRecord[] {
  const conds = [eq(students.classId, classId)];
  if (f.from) conds.push(gte(attendance.date, f.from));
  if (f.to) conds.push(lte(attendance.date, f.to));
  if (f.studentId !== undefined) conds.push(eq(attendance.studentId, f.studentId));
  return db
    .select({ a: attendance })
    .from(attendance)
    .innerJoin(students, eq(students.id, attendance.studentId))
    .where(and(...conds))
    // 'sang' > 'chieu' theo bảng chữ cái → desc để buổi sáng đứng trước
    .orderBy(asc(attendance.date), asc(attendance.studentId), desc(attendance.session), asc(attendance.id))
    .all()
    .map((r) => toAttendanceRecord(r.a));
}

export interface AttendanceEntryInput {
  studentId: number;
  session: AttendanceSession;
  /** null = có mặt → xoá bản ghi nghỉ */
  kind: AttendanceKind | null;
  /** không gửi → giữ lý do cũ khi cập nhật, '' khi tạo mới */
  reason?: string;
}

/**
 * Ghi chuyên cần của một ngày: `kind` null → xoá bản ghi (học sinh, ngày, buổi); ngược lại upsert theo
 * UNIQUE(studentId, date, session). Mọi học sinh phải thuộc lớp (400). Trả về các bản ghi nghỉ của lớp trong ngày.
 */
export function saveAttendanceDay(db: DbOrTx, classId: number, date: string, entries: ReadonlyArray<AttendanceEntryInput>): AttendanceRecord[] {
  requireStudentsInClass(
    db,
    classId,
    entries.map((e) => e.studentId),
  );
  for (const e of entries) {
    if (e.kind === null) {
      db.delete(attendance)
        .where(and(eq(attendance.studentId, e.studentId), eq(attendance.date, date), eq(attendance.session, e.session)))
        .run();
      continue;
    }
    db.insert(attendance)
      .values({ studentId: e.studentId, date, session: e.session, kind: e.kind, reason: e.reason ?? '', createdAt: nowIso() })
      .onConflictDoUpdate({
        target: [attendance.studentId, attendance.date, attendance.session],
        set: { kind: e.kind, reason: e.reason }, // reason undefined → drizzle bỏ qua → giữ lý do cũ
      })
      .run();
  }
  return listAttendance(db, classId, { from: date, to: date });
}

/**
 * Tổng hợp buổi nghỉ của học sinh đang học trong [from, to]: tổng, có phép, không phép, theo học kì
 * (`semesterOfDate` theo mốc của lớp) và `remainingTo45 = max(0, absenceLimit − total)`.
 * Sắp xếp tổng giảm dần rồi tên tiếng Việt.
 */
export function attendanceSummary(db: DbOrTx, cls: ClassRow, from: string, to: string, absenceLimit: number): AttendanceSummaryRow[] {
  const classInfo = toClassInfo(cls);
  const studentRows = sortStudentRows(
    db
      .select()
      .from(students)
      .where(and(eq(students.classId, cls.id), eq(students.status, 'active')))
      .all(),
  );
  const ids = studentRows.map((s) => s.id);
  const byStudent = new Map<number, AttendanceRecord[]>();
  if (ids.length) {
    const rows = db
      .select()
      .from(attendance)
      .where(and(inArray(attendance.studentId, ids), gte(attendance.date, from), lte(attendance.date, to)))
      .all();
    for (const r of rows) {
      const list = byStudent.get(r.studentId);
      if (list) list.push(toAttendanceRecord(r));
      else byStudent.set(r.studentId, [toAttendanceRecord(r)]);
    }
  }
  return studentRows
    .map((s): AttendanceSummaryRow => {
      const sum = summarizeAbsences(byStudent.get(s.id) ?? [], classInfo);
      return {
        studentId: s.id,
        studentName: s.fullName,
        total: sum.total,
        excused: sum.excused,
        unexcused: sum.unexcused,
        remainingTo45: Math.max(0, absenceLimit - sum.total),
        bySemester: sum.bySemester,
      };
    })
    .sort((a, b) => b.total - a.total || compareVietnameseName(a.studentName, b.studentName));
}
