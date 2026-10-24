/**
 * Dịch vụ cảnh báo: nạp dữ liệu lớp (services/results), dựng AlertInput cho engine thuần
 * `computeAlerts` (src/domain/alerts) và gắn trạng thái "đã xử lý" từ bảng alert_dismissals.
 */
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context';
import type { DbOrTx } from '../lib/db';
import { alertDismissals } from '../db/schema';
import { todayVN } from '../lib/util';
import { computeAlerts, type AlertInput } from '../../domain';
import { currentSemester } from '../../shared/dates';
import type { Alert, AlertSeverity } from '../../shared/types';
import { loadClassResults, type ClassResults } from './results';

export interface ClassAlertOptions {
  /** true = trả cả cảnh báo đã xử lý (dismissed=true, kèm dismissedNote) */
  includeDismissed?: boolean;
  /** chỉ tính cảnh báo của một học sinh */
  studentId?: number;
}

export interface DismissalInfo {
  note: string;
  dismissedAt: string;
}

/** Toàn bộ cảnh báo đã xử lý: key → { note, dismissedAt } (key chứa studentId nên duy nhất toàn cục) */
export function loadDismissals(db: DbOrTx): Map<string, DismissalInfo> {
  const map = new Map<string, DismissalInfo>();
  for (const r of db.select().from(alertDismissals).all()) map.set(r.alertKey, { note: r.note, dismissedAt: r.dismissedAt });
  return map;
}

/** Dựng đầu vào cho engine cảnh báo từ kết quả lớp đã nạp */
export function buildAlertInput(res: ClassResults, dismissedKeys: ReadonlySet<string>, today: string): AlertInput {
  const semesterResults: AlertInput['semesterResults'] = {};
  const yearResults: AlertInput['yearResults'] = {};
  const academic: AlertInput['academic'] = {};
  for (const [id, r] of res.byStudent) {
    semesterResults[id] = r.academics.semesters;
    yearResults[id] = r.academics.year;
    academic[id] = r.academics.academic;
  }
  return {
    students: res.students.map((s) => ({ id: s.id, name: s.fullName, status: s.status })),
    subjects: res.activeSubjects,
    records: res.records,
    semesterResults,
    yearResults,
    academic,
    violations: res.violations,
    attendance: res.attendance,
    dismissedKeys,
    classDates: res.classInfo,
    currentSemester: currentSemester(res.classInfo, today),
  };
}

/**
 * Cảnh báo từ kết quả lớp đã nạp (dùng lại khi dashboard đã có ClassResults).
 * Gắn `dismissedNote` cho cảnh báo đã xử lý; lọc bỏ chúng nếu !includeDismissed.
 */
export function alertsForResults(ctx: AppContext, res: ClassResults, opts: ClassAlertOptions = {}): Alert[] {
  const today = todayVN(ctx.now());
  const dismissals = loadDismissals(ctx.db);
  const alerts = computeAlerts(buildAlertInput(res, new Set(dismissals.keys()), today), ctx.settings.alertThresholds(), today);
  const out: Alert[] = [];
  for (const a of alerts) {
    if (opts.studentId !== undefined && a.studentId !== opts.studentId) continue;
    if (!a.dismissed) {
      out.push(a);
      continue;
    }
    if (!opts.includeDismissed) continue;
    const d = dismissals.get(a.key);
    out.push(d ? { ...a, dismissedNote: d.note } : a);
  }
  return out;
}

/** Cảnh báo của lớp (chỉ học sinh đang học, môn đang hoạt động) tại ngày hôm nay (giờ VN) */
export function computeClassAlerts(ctx: AppContext, classId: number, opts: ClassAlertOptions = {}): Alert[] {
  const res = loadClassResults(ctx.db, classId, {
    absenceLimit: ctx.settings.alertThresholds().absenceLimit,
    // mọi loại cảnh báo đều tính độc lập theo từng học sinh → chỉ nạp học sinh được yêu cầu
    studentIds: opts.studentId !== undefined ? [opts.studentId] : undefined,
  });
  return alertsForResults(ctx, res, opts);
}

/** Đếm cảnh báo chưa xử lý theo mức */
export function countAlertsBySeverity(alerts: ReadonlyArray<Alert>): Record<AlertSeverity, number> {
  const counts: Record<AlertSeverity, number> = { info: 0, warning: 0, danger: 0 };
  for (const a of alerts) if (!a.dismissed) counts[a.severity]++;
  return counts;
}

/** Đánh dấu đã xử lý (upsert theo key; ghi đè ghi chú và thời điểm) */
export function dismissAlert(ctx: AppContext, key: string, note = ''): void {
  const now = ctx.now().toISOString();
  ctx.db
    .insert(alertDismissals)
    .values({ alertKey: key, note, dismissedAt: now })
    .onConflictDoUpdate({ target: alertDismissals.alertKey, set: { note, dismissedAt: now } })
    .run();
}

/** Bỏ đánh dấu đã xử lý; false nếu key chưa từng được đánh dấu */
export function undismissAlert(ctx: AppContext, key: string): boolean {
  const result = ctx.db.delete(alertDismissals).where(eq(alertDismissals.alertKey, key)).run();
  return result.changes > 0;
}
