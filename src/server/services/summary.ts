/**
 * Tổng hợp cuối kì / cả năm (ClassSummary), phiếu liên lạc (StudentReport) và số liệu tổng quan (Dashboard).
 * Toàn bộ tính toán TT22 lấy từ services/results (engine src/domain); ở đây chỉ gom theo kì và thống kê.
 */
import { and, count, eq, inArray } from 'drizzle-orm';
import type { AppContext } from '../context';
import { messages, students } from '../db/schema';
import { notFound } from '../lib/errors';
import { todayVN } from '../lib/util';
import { divideRoundHalfUp1, toTenths, weeklyPoints, type ThiDuaEntry } from '../../domain';
import { currentSemester, periodOfSemester, periodRange, weekRange } from '../../shared/dates';
import type {
  AlertSeverity,
  AttendanceRecord,
  ClassInfo,
  ClassSummary,
  CommentLevel,
  ConductResult,
  Dashboard,
  Level4,
  Period,
  PromotionStatus,
  RewardTitle,
  StudentReport,
  SummaryRow,
  ViolationWithStudent,
} from '../../shared/types';
import { alertsForResults, countAlertsBySeverity } from './alerts';
import { dateRangeFilter, loadClassResults, subjectValueForPeriod, type ClassResults } from './results';
import { requireStudentWithGuardians } from './students';

/** Ngưỡng so sánh theo phần mười (tránh 6.5 vs 6.49999) */
const T_GE8 = toTenths(8);
const T_GE65 = toTenths(6.5);
const T_GE5 = toTenths(5);

/** Kì mặc định khi client không truyền: học kì đang diễn ra */
export function defaultPeriod(classInfo: ClassInfo, today: string): Period {
  return periodOfSemester(currentSemester(classInfo, today));
}

/** Mức rèn luyện của kì đang xem (cả năm = mức cuối cùng sau rèn luyện hè nếu có) */
export function conductForPeriod(conduct: ConductResult, period: Period): Level4 | null {
  if (period === 'hk1') return conduct.hk1;
  if (period === 'hk2') return conduct.hk2;
  return conduct.final;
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

const emptyLevelCounts = (): Record<Level4 | 'none', number> => ({ T: 0, K: 0, D: 0, CD: 0, none: 0 });
const emptyPromotionCounts = (): Record<PromotionStatus, number> => ({
  len_lop: 0,
  kiem_tra_lai: 0,
  ren_luyen_he: 0,
  kiem_tra_lai_va_ren_luyen_he: 0,
  o_lai_lop: 0,
  chua_du_du_lieu: 0,
});
const emptyRewardCounts = (): Record<RewardTitle, number> => ({ xuat_sac: 0, gioi: 0 });

/** Các dòng tổng hợp từ kết quả lớp đã nạp */
export function summaryRowsFromResults(res: ClassResults, period: Period): SummaryRow[] {
  const range = periodRange(res.classInfo, period);
  const attendanceBy = groupByStudent(res.attendance);
  const rows: SummaryRow[] = [];
  for (const st of res.students) {
    const r = res.byStudent.get(st.id);
    if (!r) continue;
    const subjectValues: Record<string, number | CommentLevel | null> = {};
    for (const s of res.activeSubjects) subjectValues[String(s.id)] = subjectValueForPeriod(r.academics, s.id, period);
    const inRange = <T extends { date: string }>(list: ReadonlyArray<T>): T[] => dateRangeFilter(list, range.from, range.to);
    rows.push({
      studentId: st.id,
      studentCode: st.code,
      studentName: st.fullName,
      gender: st.gender,
      status: st.status,
      subjectValues,
      academic: r.academics.academic[period],
      conduct: conductForPeriod(r.conduct, period),
      reward: period === 'year' ? r.reward : null,
      promotion: period === 'year' ? r.promotion : null,
      absences: inRange(attendanceBy.get(st.id) ?? []).length,
      violations: inRange(r.violations).length,
      commendations: inRange(r.commendations).length,
    });
  }
  return rows;
}

/** Thống kê phân bố + theo môn từ các dòng tổng hợp */
export function summarizeRows(res: ClassResults, rows: ReadonlyArray<SummaryRow>): Pick<ClassSummary, 'distribution' | 'subjectStats'> {
  const distribution: ClassSummary['distribution'] = {
    academic: emptyLevelCounts(),
    conduct: emptyLevelCounts(),
    rewards: emptyRewardCounts(),
    promotion: emptyPromotionCounts(),
  };
  for (const row of rows) {
    distribution.academic[row.academic.level ?? 'none']++;
    distribution.conduct[row.conduct ?? 'none']++;
    if (row.reward) distribution.rewards[row.reward]++;
    if (row.promotion) distribution.promotion[row.promotion.status]++;
  }

  const subjectStats: ClassSummary['subjectStats'] = res.activeSubjects.map((s) => {
    const key = String(s.id);
    let sumTenths = 0;
    let n = 0;
    let ge8 = 0;
    let ge65 = 0;
    let ge5 = 0;
    let lt5 = 0;
    let cd = 0;
    for (const row of rows) {
      const v = row.subjectValues[key];
      if (v === null || v === undefined) continue;
      if (typeof v === 'number') {
        const t = toTenths(v);
        sumTenths += t;
        n++;
        if (t >= T_GE8) ge8++;
        if (t >= T_GE65) ge65++;
        if (t >= T_GE5) ge5++;
        else lt5++;
      } else if (v === 'CD') {
        cd++;
      }
    }
    return {
      subjectId: s.id,
      name: s.name,
      kind: s.kind,
      // trung bình cộng các ĐTB, làm tròn nửa lên 1 chữ số thập phân bằng số học nguyên (phần mười)
      average: n > 0 ? divideRoundHalfUp1(sumTenths, n) : null,
      ge8,
      ge65,
      ge5,
      lt5,
      cd,
    };
  });
  return { distribution, subjectStats };
}

export interface ClassSummaryOptions {
  /** true = gồm cả học sinh đã chuyển/thôi học */
  includeInactive?: boolean;
}

/** GET /classes/:classId/summary */
export function buildClassSummary(ctx: AppContext, classId: number, period: Period, opts: ClassSummaryOptions = {}): ClassSummary {
  const res = loadClassResults(ctx.db, classId, {
    includeInactive: opts.includeInactive,
    absenceLimit: ctx.settings.alertThresholds().absenceLimit,
  });
  const rows = summaryRowsFromResults(res, period);
  return { classInfo: res.classInfo, period, subjects: res.activeSubjects, rows, ...summarizeRows(res, rows) };
}

/** GET /students/:id/report – phiếu liên lạc (kể cả học sinh đã chuyển/thôi học) */
export function buildStudentReport(ctx: AppContext, studentId: number, period: Period): StudentReport {
  const student = requireStudentWithGuardians(ctx.db, studentId);
  // nạp theo lớp với studentIds=[id] để có cả classInfo lẫn bản ghi chuyên cần thô (loadStudentResults chỉ trả tổng buổi nghỉ)
  const res = loadClassResults(ctx.db, student.classId, {
    includeInactive: true,
    studentIds: [studentId],
    absenceLimit: ctx.settings.alertThresholds().absenceLimit,
  });
  const r = res.byStudent.get(studentId);
  if (!r) throw notFound('Học sinh');
  const range = periodRange(res.classInfo, period);
  const inRange = <T extends { date: string }>(list: ReadonlyArray<T>): T[] => dateRangeFilter(list, range.from, range.to);
  const byDateDesc = <T extends { date: string; id: number }>(a: T, b: T): number => b.date.localeCompare(a.date) || b.id - a.id;

  const attendance: AttendanceRecord[] = inRange(res.attendance.filter((a) => a.studentId === studentId));
  const excused = attendance.filter((a) => a.kind === 'co_phep').length;
  const conductRow = period === 'hk1' ? r.conductRows.hk1 : r.conductRows.hk2;

  return {
    classInfo: res.classInfo,
    period,
    student,
    subjects: period === 'year' ? r.academics.year : r.academics.semesters[period === 'hk1' ? '1' : '2'],
    academic: r.academics.academic[period],
    conduct: r.conduct,
    conductComment: conductRow?.comment ?? '',
    reward: period === 'year' ? r.reward : null,
    promotion: period === 'year' ? r.promotion : null,
    absences: { total: attendance.length, excused, unexcused: attendance.length - excused },
    violations: inRange(r.violations).sort(byDateDesc),
    commendations: inRange(r.commendations).sort(byDateDesc),
    generatedAt: ctx.now().toISOString(),
  };
}

/** Số tin nhắn đang chờ gửi (pending / manual_pending) của học sinh trong lớp */
export function countPendingMessages(ctx: AppContext, classId: number): number {
  return (
    ctx.db
      .select({ n: count() })
      .from(messages)
      .innerJoin(students, eq(students.id, messages.studentId))
      .where(and(eq(students.classId, classId), inArray(messages.status, ['pending', 'manual_pending'])))
      .get()?.n ?? 0
  );
}

/** GET /classes/:classId/dashboard */
export function buildDashboard(ctx: AppContext, classId: number): Dashboard {
  const today = todayVN(ctx.now());
  const thiDua = ctx.settings.thiDua();
  const res = loadClassResults(ctx.db, classId, { absenceLimit: ctx.settings.alertThresholds().absenceLimit });
  const alerts = alertsForResults(ctx, res);
  const alertCounts: Record<AlertSeverity, number> = countAlertsBySeverity(alerts);

  const week = weekRange(today, thiDua.weekStartsOn);
  const violationsThisWeek = dateRangeFilter(res.violations, week.from, week.to).length;
  // số học sinh vắng hôm nay (một học sinh nghỉ cả 2 buổi chỉ đếm 1)
  const absencesToday = new Set(res.attendance.filter((a) => a.date === today).map((a) => a.studentId)).size;

  const entries: ThiDuaEntry[] = [
    ...res.violations.map((v): ThiDuaEntry => ({ studentId: v.studentId, date: v.date, points: v.points, kind: 'violation' })),
    ...res.commendations.map((c): ThiDuaEntry => ({ studentId: c.studentId, date: c.date, points: c.points, kind: 'commendation' })),
  ];
  const weekThiDua = weeklyPoints(
    entries,
    res.students.map((s) => ({ id: s.id, name: s.fullName })),
    week.from,
    week.to,
    thiDua.basePoints,
  );

  const studentName = new Map(res.students.map((s) => [s.id, s.fullName]));
  const typeName = new Map(res.violationTypes.map((t) => [t.id, t.name]));
  const recentViolations: ViolationWithStudent[] = [...res.violations]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .slice(0, 10)
    .map((v) => ({
      ...v,
      studentName: studentName.get(v.studentId) ?? '',
      typeName: v.typeId !== null ? (typeName.get(v.typeId) ?? null) : null,
    }));

  return {
    classInfo: res.classInfo,
    studentCount: res.students.length,
    today,
    alerts: alertCounts,
    violationsThisWeek,
    absencesToday,
    pendingMessages: countPendingMessages(ctx, classId),
    weekThiDua,
    recentViolations,
    topAlerts: alerts.slice(0, 10),
    currentSemester: currentSemester(res.classInfo, today),
  };
}
