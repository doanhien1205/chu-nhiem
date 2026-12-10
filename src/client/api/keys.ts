import type { Period, Semester } from '../../shared/types';
import type {
  ActivityFilters,
  ContactLogFilters,
  DeviceReadingFilters,
  FundTransactionFilters,
  JournalFilters,
  LeaveRequestFilters,
  TimelineFilters,
} from './types';

/** Bộ lọc dùng cho khoá truy vấn – giá trị rỗng được chuẩn hoá về undefined để khoá ổn định. */
export type KeyFilters = Record<string, string | number | boolean | null | undefined>;

/** Chấp nhận mọi object bộ lọc (interface không có index signature) và chỉ giữ giá trị nguyên thuỷ. */
function norm(filters?: object): KeyFilters {
  const out: KeyFilters = {};
  if (!filters) return out;
  const rec = filters as Record<string, unknown>;
  for (const k of Object.keys(rec).sort()) {
    const v = rec[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

/**
 * Nhà máy khoá truy vấn TanStack Query.
 * Mọi dữ liệu theo lớp nằm dưới tiền tố `['classes', classId]` để có thể huỷ bộ nhớ đệm cả lớp
 * bằng `queryClient.invalidateQueries({ queryKey: keys.classScope(classId) })`.
 */
export const keys = {
  auth: () => ['auth'] as const,

  classes: () => ['classes'] as const,
  currentClass: () => ['classes', 'current'] as const,
  class: (id: number) => ['classes', id] as const,
  /** Tiền tố cho mọi dữ liệu thuộc một lớp */
  classScope: (classId: number) => ['classes', classId] as const,

  students: (classId: number, params?: object) => ['classes', classId, 'students', norm(params)] as const,
  studentsScope: (classId: number) => ['classes', classId, 'students'] as const,
  student: (id: number) => ['students', id] as const,
  studentScores: (id: number) => ['students', id, 'scores'] as const,

  subjects: (classId: number) => ['classes', classId, 'subjects'] as const,

  scores: (classId: number, subjectId: number, semester: Semester) =>
    ['classes', classId, 'scores', subjectId, semester] as const,
  scoresScope: (classId: number) => ['classes', classId, 'scores'] as const,
  retests: (classId: number) => ['classes', classId, 'retests'] as const,

  conduct: (classId: number) => ['classes', classId, 'conduct'] as const,

  violationTypes: (classId: number | null) => ['violation-types', classId ?? 'shared'] as const,
  violationTypesScope: () => ['violation-types'] as const,
  violations: (classId: number, filters?: object) => ['classes', classId, 'violations', norm(filters)] as const,
  violationsScope: (classId: number) => ['classes', classId, 'violations'] as const,
  disciplineSummary: (classId: number, from?: string, to?: string) =>
    ['classes', classId, 'discipline', 'summary', norm({ from, to })] as const,
  disciplineScope: (classId: number) => ['classes', classId, 'discipline'] as const,

  attendance: (classId: number, from?: string, to?: string) =>
    ['classes', classId, 'attendance', 'range', norm({ from, to })] as const,
  attendanceSummary: (classId: number) => ['classes', classId, 'attendance', 'summary'] as const,
  attendanceScope: (classId: number) => ['classes', classId, 'attendance'] as const,

  commendations: (classId: number) => ['classes', classId, 'commendations'] as const,

  alerts: (classId: number, includeDismissed = false) => ['classes', classId, 'alerts', { includeDismissed }] as const,
  alertsScope: (classId: number) => ['classes', classId, 'alerts'] as const,

  messages: (classId: number, filters?: object) => ['classes', classId, 'messages', norm(filters)] as const,
  messagesScope: (classId: number) => ['classes', classId, 'messages'] as const,
  templates: () => ['message-templates'] as const,

  settings: () => ['settings'] as const,

  zalo: () => ['zalo'] as const,
  zaloStatus: () => ['zalo', 'status'] as const,
  zaloFollowers: () => ['zalo', 'followers'] as const,
  znsTemplates: () => ['zalo', 'zns', 'templates'] as const,

  dashboard: (classId: number) => ['classes', classId, 'dashboard'] as const,
  summary: (classId: number, period: Period) => ['classes', classId, 'summary', period] as const,
  summaryScope: (classId: number) => ['classes', classId, 'summary'] as const,
  report: (studentId: number, period: Period) => ['students', studentId, 'report', period] as const,

  // ---------- Mở rộng (docs/DESIGN.md mục 9) ----------
  // Sơ đồ chỗ ngồi
  seatingLayouts: (classId: number) => ['classes', classId, 'seating', 'layouts'] as const,
  seatingOverlay: (classId: number, date?: string) => ['classes', classId, 'seating', 'overlay', norm({ date })] as const,
  /** Mọi dữ liệu sơ đồ của lớp (danh sách + phủ trạng thái) */
  seatingScope: (classId: number) => ['classes', classId, 'seating'] as const,
  /** Một sơ đồ cụ thể (GET /seating/:id) – không theo lớp */
  seatingLayout: (id: number) => ['seating', id] as const,
  seatingLayoutScope: () => ['seating'] as const,

  // Thiết bị & check-in
  devices: (classId: number) => ['classes', classId, 'devices'] as const,
  deviceReadings: (id: number, filters?: DeviceReadingFilters) => ['devices', id, 'readings', norm(filters)] as const,
  deviceReadingsScope: (id?: number) => (id === undefined ? (['devices'] as const) : (['devices', id] as const)),
  checkins: (classId: number, date?: string) => ['classes', classId, 'checkins', norm({ date })] as const,
  checkinsScope: (classId: number) => ['classes', classId, 'checkins'] as const,

  // Quỹ lớp
  fundSummary: (classId: number) => ['classes', classId, 'fund', 'summary'] as const,
  fundItems: (classId: number, includeInactive = false) => ['classes', classId, 'fund', 'items', { includeInactive }] as const,
  fundItemsScope: (classId: number) => ['classes', classId, 'fund', 'items'] as const,
  /** Trạng thái một khoản thu (GET /fund/items/:id/status) – không theo lớp */
  fundItemStatus: (id: number) => ['fund', 'items', id, 'status'] as const,
  fundItemStatusScope: () => ['fund'] as const,
  fundStudents: (classId: number) => ['classes', classId, 'fund', 'students'] as const,
  fundTransactions: (classId: number, filters?: FundTransactionFilters) =>
    ['classes', classId, 'fund', 'transactions', norm(filters)] as const,
  fundTransactionsScope: (classId: number) => ['classes', classId, 'fund', 'transactions'] as const,
  /** Mọi dữ liệu quỹ của lớp */
  fundScope: (classId: number) => ['classes', classId, 'fund'] as const,

  // Dấu vết số
  activity: (classId: number, filters?: ActivityFilters) => ['classes', classId, 'activity', norm(filters)] as const,
  activityScope: (classId: number) => ['classes', classId, 'activity'] as const,
  timeline: (studentId: number, filters?: TimelineFilters) =>
    ['students', studentId, 'timeline', norm({ ...filters, kinds: filters?.kinds?.join(',') })] as const,
  timelineScope: (studentId: number) => ['students', studentId, 'timeline'] as const,
  contactLogs: (classId: number, filters?: ContactLogFilters) => ['classes', classId, 'contact-logs', norm(filters)] as const,
  contactLogsScope: (classId: number) => ['classes', classId, 'contact-logs'] as const,
  organization: (classId: number) => ['classes', classId, 'organization'] as const,

  // Sổ chủ nhiệm, thông báo, xin phép, sổ đầu bài
  journal: (classId: number, filters?: JournalFilters) => ['classes', classId, 'journal', 'entries', norm(filters)] as const,
  weekSummary: (classId: number, weekStart?: string) => ['classes', classId, 'journal', 'week-summary', norm({ weekStart })] as const,
  /** Nhật ký + tổng hợp tuần */
  journalScope: (classId: number) => ['classes', classId, 'journal'] as const,
  announcements: (classId: number, includeExpired = false) => ['classes', classId, 'announcements', { includeExpired }] as const,
  announcementsScope: (classId: number) => ['classes', classId, 'announcements'] as const,
  leaveRequests: (classId: number, filters?: LeaveRequestFilters) => ['classes', classId, 'leave-requests', norm(filters)] as const,
  leaveRequestsScope: (classId: number) => ['classes', classId, 'leave-requests'] as const,
  lessonLogs: (classId: number, from?: string, to?: string) => ['classes', classId, 'lesson-logs', 'range', norm({ from, to })] as const,
  lessonSummary: (classId: number, from?: string, to?: string) =>
    ['classes', classId, 'lesson-logs', 'summary', norm({ from, to })] as const,
  lessonLogsScope: (classId: number) => ['classes', classId, 'lesson-logs'] as const,

  // Cổng phụ huynh (cài đặt phía GVCN)
  portalSettings: () => ['portal-settings'] as const,
} as const;

export type QueryKeys = typeof keys;
