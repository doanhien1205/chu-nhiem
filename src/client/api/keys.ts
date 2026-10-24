import type { Period, Semester } from '../../shared/types';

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
} as const;

export type QueryKeys = typeof keys;
