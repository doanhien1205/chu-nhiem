/**
 * Hook TanStack Query cho các truy vấn/mutation hay dùng.
 * Mọi hook theo lớp nhận `classId` có thể null/undefined → tự tắt (`enabled: false`).
 */
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import type { Period, ScoreEntry, Semester } from '../../shared/types';
import * as ep from './endpoints';
import { keys } from './keys';
import type {
  ActivityFilters,
  ContactLogFilters,
  DeviceReadingFilters,
  FundTransactionFilters,
  JournalFilters,
  LeaveRequestFilters,
  MessageFilters,
  StudentFilters,
  TimelineFilters,
  ViolationFilters,
} from './types';

export { useCurrentClass, useOptionalCurrentClass } from '../providers/ClassContext';

type Id = number | null | undefined;
const on = (...ids: Id[]) => ids.every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);

/** Tuỳ chọn phụ cho query (bỏ queryKey/queryFn) */
type Extra<T> = Omit<UseQueryOptions<T, Error, T>, 'queryKey' | 'queryFn'>;

// ---------- Auth / Lớp ----------
export function useAuthStatus(extra?: Extra<Awaited<ReturnType<typeof ep.getAuthStatus>>>) {
  return useQuery({ queryKey: keys.auth(), queryFn: ep.getAuthStatus, staleTime: Infinity, retry: false, ...extra });
}

export function useClasses() {
  return useQuery({ queryKey: keys.classes(), queryFn: ep.getClasses });
}

/** Truy vấn GET /classes/current (null khi chưa có lớp). ClassProvider dùng hook này. */
export function useCurrentClassQuery() {
  return useQuery({ queryKey: keys.currentClass(), queryFn: ep.getCurrentClass, staleTime: 5 * 60_000 });
}

export function useClass(id: Id) {
  return useQuery({ queryKey: keys.class(id ?? 0), queryFn: () => ep.getClass(id as number), enabled: on(id) });
}

// ---------- Học sinh ----------
export function useStudents(classId: Id, params?: StudentFilters) {
  return useQuery({
    queryKey: keys.students(classId ?? 0, params),
    queryFn: () => ep.getStudents(classId as number, params),
    enabled: on(classId),
  });
}

export function useStudent(id: Id) {
  return useQuery({ queryKey: keys.student(id ?? 0), queryFn: () => ep.getStudent(id as number), enabled: on(id) });
}

export function useStudentScores(id: Id) {
  return useQuery({
    queryKey: keys.studentScores(id ?? 0),
    queryFn: () => ep.getStudentScores(id as number),
    enabled: on(id),
  });
}

// ---------- Môn học & điểm ----------
export function useSubjects(classId: Id) {
  return useQuery({
    queryKey: keys.subjects(classId ?? 0),
    queryFn: () => ep.getSubjects(classId as number),
    enabled: on(classId),
    staleTime: 5 * 60_000,
  });
}

export function useScoreSheet(classId: Id, subjectId: Id, semester: Semester) {
  return useQuery({
    queryKey: keys.scores(classId ?? 0, subjectId ?? 0, semester),
    queryFn: () => ep.getScoreSheet(classId as number, subjectId as number, semester),
    enabled: on(classId, subjectId),
  });
}

export function useRetests(classId: Id) {
  return useQuery({ queryKey: keys.retests(classId ?? 0), queryFn: () => ep.getRetests(classId as number), enabled: on(classId) });
}

// ---------- Rèn luyện ----------
export function useConduct(classId: Id) {
  return useQuery({ queryKey: keys.conduct(classId ?? 0), queryFn: () => ep.getConduct(classId as number), enabled: on(classId) });
}

// ---------- Vi phạm / kỷ luật ----------
export function useViolationTypes(classId: Id) {
  return useQuery({
    queryKey: keys.violationTypes(classId ?? null),
    queryFn: () => ep.getViolationTypes(classId ?? null),
    staleTime: 5 * 60_000,
  });
}

export function useViolations(classId: Id, filters?: ViolationFilters) {
  return useQuery({
    queryKey: keys.violations(classId ?? 0, filters),
    queryFn: () => ep.getViolations(classId as number, filters),
    enabled: on(classId),
  });
}

export function useDisciplineSummary(classId: Id, from?: string, to?: string) {
  return useQuery({
    queryKey: keys.disciplineSummary(classId ?? 0, from, to),
    queryFn: () => ep.getDisciplineSummary(classId as number, from, to),
    enabled: on(classId),
  });
}

// ---------- Chuyên cần ----------
export function useAttendance(classId: Id, from?: string, to?: string) {
  return useQuery({
    queryKey: keys.attendance(classId ?? 0, from, to),
    queryFn: () => ep.getAttendance(classId as number, from, to),
    enabled: on(classId),
  });
}

export function useAttendanceSummary(classId: Id) {
  return useQuery({
    queryKey: keys.attendanceSummary(classId ?? 0),
    queryFn: () => ep.getAttendanceSummary(classId as number),
    enabled: on(classId),
  });
}

// ---------- Khen thưởng ----------
export function useCommendations(classId: Id) {
  return useQuery({
    queryKey: keys.commendations(classId ?? 0),
    queryFn: () => ep.getCommendations(classId as number),
    enabled: on(classId),
  });
}

// ---------- Cảnh báo ----------
export function useAlerts(classId: Id, includeDismissed = false) {
  return useQuery({
    queryKey: keys.alerts(classId ?? 0, includeDismissed),
    queryFn: () => ep.getAlerts(classId as number, includeDismissed),
    enabled: on(classId),
    staleTime: 60_000,
  });
}

// ---------- Tin nhắn ----------
export function useMessages(classId: Id, filters?: MessageFilters) {
  return useQuery({
    queryKey: keys.messages(classId ?? 0, filters),
    queryFn: () => ep.getMessages(classId as number, filters),
    enabled: on(classId),
  });
}

export function useMessageTemplates() {
  return useQuery({ queryKey: keys.templates(), queryFn: ep.getMessageTemplates, staleTime: 5 * 60_000 });
}

// ---------- Cài đặt / Zalo ----------
export function useSettings() {
  return useQuery({ queryKey: keys.settings(), queryFn: ep.getSettings, staleTime: 5 * 60_000 });
}

export function useZaloStatus() {
  return useQuery({ queryKey: keys.zaloStatus(), queryFn: ep.getZaloStatus });
}

export function useZaloFollowers(enabled = true) {
  return useQuery({ queryKey: keys.zaloFollowers(), queryFn: ep.getZaloFollowers, enabled });
}

// ---------- Tổng quan / tổng hợp ----------
export function useDashboard(classId: Id) {
  return useQuery({
    queryKey: keys.dashboard(classId ?? 0),
    queryFn: () => ep.getDashboard(classId as number),
    enabled: on(classId),
    staleTime: 15_000,
  });
}

export function useClassSummary(classId: Id, period: Period) {
  return useQuery({
    queryKey: keys.summary(classId ?? 0, period),
    queryFn: () => ep.getClassSummary(classId as number, period),
    enabled: on(classId),
  });
}

export function useStudentReport(studentId: Id, period: Period) {
  return useQuery({
    queryKey: keys.report(studentId ?? 0, period),
    queryFn: () => ep.getStudentReport(studentId as number, period),
    enabled: on(studentId),
  });
}

// =====================================================================
// Mở rộng (docs/DESIGN.md mục 9) – truy vấn
// =====================================================================

// ---------- Sơ đồ chỗ ngồi ----------
export function useSeatingLayouts(classId: Id) {
  return useQuery({
    queryKey: keys.seatingLayouts(classId ?? 0),
    queryFn: () => ep.getSeatingLayouts(classId as number),
    enabled: on(classId),
  });
}

export function useSeatingLayout(id: Id) {
  return useQuery({ queryKey: keys.seatingLayout(id ?? 0), queryFn: () => ep.getSeatingLayout(id as number), enabled: on(id) });
}

/** Phủ trạng thái (vắng, cảnh báo, check-in, sinh nhật…) – làm mới mỗi 30 giây khi mở sơ đồ. */
export function useSeatingOverlay(classId: Id, date?: string, extra?: Extra<Awaited<ReturnType<typeof ep.getSeatingOverlay>>>) {
  return useQuery({
    queryKey: keys.seatingOverlay(classId ?? 0, date),
    queryFn: () => ep.getSeatingOverlay(classId as number, date),
    enabled: on(classId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    ...extra,
  });
}

// ---------- Thiết bị & check-in ----------
export function useDevices(classId: Id) {
  return useQuery({ queryKey: keys.devices(classId ?? 0), queryFn: () => ep.getDevices(classId as number), enabled: on(classId) });
}

export function useDeviceReadings(id: Id, filters?: DeviceReadingFilters, extra?: Extra<Awaited<ReturnType<typeof ep.getDeviceReadings>>>) {
  return useQuery({
    queryKey: keys.deviceReadings(id ?? 0, filters),
    queryFn: () => ep.getDeviceReadings(id as number, filters),
    enabled: on(id),
    ...extra,
  });
}

export function useCheckins(classId: Id, date?: string) {
  return useQuery({
    queryKey: keys.checkins(classId ?? 0, date),
    queryFn: () => ep.getCheckins(classId as number, date),
    enabled: on(classId),
    staleTime: 15_000,
  });
}

// ---------- Quỹ lớp ----------
export function useFundSummary(classId: Id) {
  return useQuery({ queryKey: keys.fundSummary(classId ?? 0), queryFn: () => ep.getFundSummary(classId as number), enabled: on(classId) });
}

export function useFundItems(classId: Id, includeInactive = false) {
  return useQuery({
    queryKey: keys.fundItems(classId ?? 0, includeInactive),
    queryFn: () => ep.getFundItems(classId as number, includeInactive),
    enabled: on(classId),
  });
}

export function useFundItemStatus(id: Id) {
  return useQuery({ queryKey: keys.fundItemStatus(id ?? 0), queryFn: () => ep.getFundItemStatus(id as number), enabled: on(id) });
}

export function useFundStudents(classId: Id) {
  return useQuery({ queryKey: keys.fundStudents(classId ?? 0), queryFn: () => ep.getFundStudents(classId as number), enabled: on(classId) });
}

export function useFundTransactions(classId: Id, filters?: FundTransactionFilters) {
  return useQuery({
    queryKey: keys.fundTransactions(classId ?? 0, filters),
    queryFn: () => ep.getFundTransactions(classId as number, filters),
    enabled: on(classId),
  });
}

// ---------- Dấu vết số ----------
export function useActivity(classId: Id, filters?: ActivityFilters) {
  return useQuery({
    queryKey: keys.activity(classId ?? 0, filters),
    queryFn: () => ep.getActivity(classId as number, filters),
    enabled: on(classId),
  });
}

export function useStudentTimeline(studentId: Id, filters?: TimelineFilters) {
  return useQuery({
    queryKey: keys.timeline(studentId ?? 0, filters),
    queryFn: () => ep.getStudentTimeline(studentId as number, filters),
    enabled: on(studentId),
  });
}

export function useContactLogs(classId: Id, filters?: ContactLogFilters) {
  return useQuery({
    queryKey: keys.contactLogs(classId ?? 0, filters),
    queryFn: () => ep.getContactLogs(classId as number, filters),
    enabled: on(classId),
  });
}

export function useOrganization(classId: Id) {
  return useQuery({
    queryKey: keys.organization(classId ?? 0),
    queryFn: () => ep.getOrganization(classId as number),
    enabled: on(classId),
  });
}

// ---------- Sổ chủ nhiệm ----------
export function useJournal(classId: Id, filters?: JournalFilters) {
  return useQuery({
    queryKey: keys.journal(classId ?? 0, filters),
    queryFn: () => ep.getJournal(classId as number, filters),
    enabled: on(classId),
  });
}

export function useWeekSummary(classId: Id, weekStart?: string) {
  return useQuery({
    queryKey: keys.weekSummary(classId ?? 0, weekStart),
    queryFn: () => ep.getWeekSummary(classId as number, weekStart),
    enabled: on(classId),
  });
}

export function useAnnouncements(classId: Id, includeExpired = false) {
  return useQuery({
    queryKey: keys.announcements(classId ?? 0, includeExpired),
    queryFn: () => ep.getAnnouncements(classId as number, includeExpired),
    enabled: on(classId),
  });
}

export function useLeaveRequests(classId: Id, filters?: LeaveRequestFilters) {
  return useQuery({
    queryKey: keys.leaveRequests(classId ?? 0, filters),
    queryFn: () => ep.getLeaveRequests(classId as number, filters),
    enabled: on(classId),
  });
}

export function useLessonLogs(classId: Id, from?: string, to?: string) {
  return useQuery({
    queryKey: keys.lessonLogs(classId ?? 0, from, to),
    queryFn: () => ep.getLessonLogs(classId as number, from, to),
    enabled: on(classId),
  });
}

export function useLessonSummary(classId: Id, from?: string, to?: string) {
  return useQuery({
    queryKey: keys.lessonSummary(classId ?? 0, from, to),
    queryFn: () => ep.getLessonSummary(classId as number, from, to),
    enabled: on(classId),
  });
}

// ---------- Cổng phụ huynh (cài đặt phía GVCN) ----------
export function usePortalSettings() {
  return useQuery({ queryKey: keys.portalSettings(), queryFn: ep.getPortalSettings, staleTime: 5 * 60_000 });
}

// =====================================================================
// Mutation – huỷ bộ nhớ đệm đúng khoá sau khi thành công
// =====================================================================

/** Trả hàm huỷ cache cho các nhóm dữ liệu của một lớp. */
export function useInvalidate() {
  const qc = useQueryClient();
  return {
    all: () => qc.invalidateQueries(),
    classScope: (classId: number) => qc.invalidateQueries({ queryKey: keys.classScope(classId) }),
    students: (classId: number) => qc.invalidateQueries({ queryKey: keys.studentsScope(classId) }),
    student: (id: number) => qc.invalidateQueries({ queryKey: keys.student(id) }),
    /** Điểm thay đổi → bảng điểm, tổng hợp, cảnh báo, tổng quan, hồ sơ HS */
    scores: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.scoresScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
        qc.invalidateQueries({ queryKey: ['students'] }),
      ]),
    discipline: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.violationsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.disciplineScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.conduct(classId) }),
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
        qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
      ]),
    attendance: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.attendanceScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.conduct(classId) }),
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
        qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
      ]),
    alerts: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
      ]),
    messages: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.messagesScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
      ]),

    // ---------- Mở rộng (mục 9) ----------
    /** Nhật ký hoạt động + dòng thời gian học sinh (mọi thao tác ghi đều để lại dấu vết) */
    activity: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.activityScope(classId) }),
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'students' && q.queryKey[2] === 'timeline' }),
      ]),
    /** Sơ đồ chỗ ngồi: danh sách + phủ trạng thái + từng sơ đồ; đổi chỗ ghi activity_log */
    seating: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.seatingScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.seatingLayoutScope() }),
        qc.invalidateQueries({ queryKey: keys.activityScope(classId) }),
      ]),
    devices: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.devices(classId) }),
        qc.invalidateQueries({ queryKey: keys.deviceReadingsScope() }),
      ]),
    /** Check-in đổi → phủ trạng thái sơ đồ cũng đổi */
    checkins: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.checkinsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.seatingScope(classId) }),
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'students' && q.queryKey[2] === 'timeline' }),
      ]),
    /** Quỹ: tổng quan, khoản thu, trạng thái khoản thu, ma trận, sổ quỹ (+ dấu vết) */
    fund: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.fundScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.fundItemStatusScope() }),
        qc.invalidateQueries({ queryKey: keys.activityScope(classId) }),
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'students' && q.queryKey[2] === 'timeline' }),
      ]),
    contactLogs: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.contactLogsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.activityScope(classId) }),
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'students' && q.queryKey[2] === 'timeline' }),
      ]),
    /** Chức vụ/tổ đổi → danh sách HS, hồ sơ, sơ đồ (xếp theo tổ) */
    organization: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.organization(classId) }),
        qc.invalidateQueries({ queryKey: keys.studentsScope(classId) }),
        qc.invalidateQueries({ queryKey: ['students'] }),
        qc.invalidateQueries({ queryKey: keys.seatingScope(classId) }),
      ]),
    /** Sổ chủ nhiệm: nhật ký + tổng hợp tuần */
    journal: (classId: number) => qc.invalidateQueries({ queryKey: keys.journalScope(classId) }),
    /** Thông báo (gửi → tạo tin nhắn → tổng quan) */
    announcements: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.announcementsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.messagesScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
      ]),
    /** Đơn xin phép: duyệt tạo chuyên cần → chuyên cần, cảnh báo, tổng quan, dòng thời gian */
    leaveRequests: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.leaveRequestsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.attendanceScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.alertsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.dashboard(classId) }),
        qc.invalidateQueries({ queryKey: keys.journalScope(classId) }),
        qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'students' && q.queryKey[2] === 'timeline' }),
      ]),
    /** Sổ đầu bài (+ tổng hợp tuần dùng xếp loại tiết) */
    lessonLogs: (classId: number) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.lessonLogsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.journalScope(classId) }),
      ]),
    portalSettings: () => qc.invalidateQueries({ queryKey: keys.portalSettings() }),
  };
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => ep.login(password),
    onSuccess: async () => {
      qc.setQueryData(keys.auth(), { requiresPassword: true, authenticated: true });
      await qc.invalidateQueries({ queryKey: keys.auth() });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ep.logout,
    onSettled: async () => {
      qc.clear();
      await qc.invalidateQueries({ queryKey: keys.auth() });
    },
  });
}

export function useCreateClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ep.ClassBody) => ep.createClass(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.classes() }),
  });
}

export function useUpdateClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.ClassBody> }) => ep.updateClass(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.classes() }),
  });
}

export function useSetCurrentClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => ep.setCurrentClass(id),
    onSuccess: async () => {
      // đổi lớp → mọi dữ liệu theo lớp cũ không còn phù hợp
      qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'classes' && typeof q.queryKey[1] === 'number' });
      await qc.invalidateQueries({ queryKey: keys.classes() });
    },
  });
}

export function useCreateStudent(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.StudentWithGuardiansBody) => ep.createStudent(classId, body),
    onSuccess: () => inv.students(classId),
  });
}

export function useUpdateStudent(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.StudentBody> }) => ep.updateStudent(id, body),
    onSuccess: (_d, v) => Promise.all([inv.students(classId), inv.student(v.id)]),
  });
}

export function useDeleteStudent(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteStudent(id),
    onSuccess: () => inv.classScope(classId),
  });
}

export function useImportStudents(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (file: File) => ep.importStudents(classId, file),
    onSuccess: () => inv.classScope(classId),
  });
}

export function useSaveScores(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (entries: Array<ScoreEntry | ep.ScoreEntryBody>) => ep.saveScores(classId, entries),
    onSuccess: () => inv.scores(classId),
  });
}

export function useSaveConduct(classId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (entries: ep.ConductEntryBody[]) => ep.saveConduct(classId, entries),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.conduct(classId) }),
        qc.invalidateQueries({ queryKey: keys.summaryScope(classId) }),
      ]),
  });
}

export function useCreateViolation(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.ViolationBody) => ep.createViolation(classId, body),
    onSuccess: () => inv.discipline(classId),
  });
}

export function useSaveAttendance(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.AttendanceDayBody) => ep.saveAttendance(classId, body),
    onSuccess: () => inv.attendance(classId),
  });
}

export function useDismissAlert(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.AlertDismissBody) => ep.dismissAlert(body),
    onSuccess: () => inv.alerts(classId),
  });
}

export function useUndismissAlert(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (key: string) => ep.undismissAlert(key),
    onSuccess: () => inv.alerts(classId),
  });
}

export function useSendMessages(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.MessageSendBody) => ep.sendMessages(body),
    onSuccess: () => inv.messages(classId),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ep.SettingsUpdateBody) => ep.updateSettings(body),
    onSuccess: (data) => {
      qc.setQueryData(keys.settings(), data);
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.settings() }),
        qc.invalidateQueries({ queryKey: keys.zalo() }),
        // ngưỡng cảnh báo/thi đua đổi → cảnh báo & tổng quan phải tính lại
        qc.invalidateQueries({ predicate: (q) => q.queryKey.includes('alerts') || q.queryKey.includes('dashboard') }),
      ]);
    },
  });
}

// =====================================================================
// Mở rộng (docs/DESIGN.md mục 9) – mutation
// =====================================================================

// ---------- Sơ đồ chỗ ngồi ----------
export function useCreateSeatingLayout(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.SeatingLayoutBody) => ep.createSeatingLayout(classId, body),
    onSuccess: () => inv.seating(classId),
  });
}

/** Cập nhật tên/phòng/chỗ ngồi/ghi chú của một sơ đồ (PUT /seating/:id). */
export function useSaveSeatingLayout(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ep.SeatingLayoutUpdateBody }) => ep.updateSeatingLayout(id, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.seatingLayout(data.id), data);
      return inv.seating(classId);
    },
  });
}

export function useDeleteSeatingLayout(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteSeatingLayout(id),
    onSuccess: () => inv.seating(classId),
  });
}

export function useActivateSeatingLayout(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.activateSeatingLayout(id),
    onSuccess: () => inv.seating(classId),
  });
}

export function useDuplicateSeatingLayout(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.duplicateSeatingLayout(id),
    onSuccess: () => inv.seating(classId),
  });
}

export function useAssignSeat(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ep.SeatAssignBody }) => ep.assignSeat(id, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.seatingLayout(data.id), data);
      return inv.seating(classId);
    },
  });
}

export function useSwapSeats(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ep.SeatSwapBody }) => ep.swapSeats(id, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.seatingLayout(data.id), data);
      return inv.seating(classId);
    },
  });
}

export function useAutoArrange(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ep.AutoArrangeBody }) => ep.autoArrange(id, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.seatingLayout(data.id), data);
      return inv.seating(classId);
    },
  });
}

// ---------- Thiết bị & check-in ----------
export function useCreateDevice(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.DeviceBody) => ep.createDevice(classId, body),
    onSuccess: () => inv.devices(classId),
  });
}

export function useUpdateDevice(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.DeviceBody> }) => ep.updateDevice(id, body),
    onSuccess: () => inv.devices(classId),
  });
}

export function useDeleteDevice(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteDevice(id),
    onSuccess: () => inv.devices(classId),
  });
}

export function useRegenerateDeviceToken(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.regenerateDeviceToken(id),
    onSuccess: () => inv.devices(classId),
  });
}

export function useCreateCheckins(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.ManualCheckinBody) => ep.createCheckins(classId, body),
    onSuccess: () => inv.checkins(classId),
  });
}

export function useDeleteCheckin(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteCheckin(id),
    onSuccess: () => inv.checkins(classId),
  });
}

// ---------- Quỹ lớp ----------
export function useCreateFundItem(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.FundItemBody) => ep.createFundItem(classId, body),
    onSuccess: () => inv.fund(classId),
  });
}

export function useUpdateFundItem(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.FundItemBody> }) => ep.updateFundItem(id, body),
    onSuccess: () => inv.fund(classId),
  });
}

export function useDeleteFundItem(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, force = false }: { id: number; force?: boolean }) => ep.deleteFundItem(id, force),
    onSuccess: () => inv.fund(classId),
  });
}

/** Ghi nhận một lần nộp của một học sinh. */
export function useRecordPayment(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ itemId, body }: { itemId: number; body: ep.FundPaymentBody }) => ep.recordPayment(itemId, body),
    onSuccess: () => inv.fund(classId),
  });
}

/** Ghi nhận nộp tiền cho nhiều học sinh cùng một khoản. */
export function useRecordPaymentsBulk(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ itemId, body }: { itemId: number; body: ep.FundPaymentBulkBody }) => ep.recordPaymentsBulk(itemId, body),
    onSuccess: () => inv.fund(classId),
  });
}

export function useDeleteFundPayment(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteFundPayment(id),
    onSuccess: () => inv.fund(classId),
  });
}

export function useCreateTransaction(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.FundTransactionBody) => ep.createFundTransaction(classId, body),
    onSuccess: () => inv.fund(classId),
  });
}

export function useUpdateTransaction(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.FundTransactionBody> }) => ep.updateFundTransaction(id, body),
    onSuccess: () => inv.fund(classId),
  });
}

export function useDeleteTransaction(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteFundTransaction(id),
    onSuccess: () => inv.fund(classId),
  });
}

// ---------- Dấu vết số ----------
export function useCreateContactLog(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ studentId, body }: { studentId: number; body: ep.ContactLogBody }) => ep.createContactLog(studentId, body),
    onSuccess: () => inv.contactLogs(classId),
  });
}

export function useUpdateContactLog(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.ContactLogBody> }) => ep.updateContactLog(id, body),
    onSuccess: () => inv.contactLogs(classId),
  });
}

export function useDeleteContactLog(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteContactLog(id),
    onSuccess: () => inv.contactLogs(classId),
  });
}

export function useSaveOrganization(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.GroupAssignBody) => ep.saveOrganization(classId, body),
    onSuccess: (data) => {
      qc.setQueryData(keys.organization(classId), data);
      return inv.organization(classId);
    },
  });
}

export function useAutoGroups(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (count: number) => ep.autoGroups(classId, count),
    onSuccess: (data) => {
      qc.setQueryData(keys.organization(classId), data);
      return inv.organization(classId);
    },
  });
}

// ---------- Sổ chủ nhiệm ----------
export function useCreateJournalEntry(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.JournalEntryBody) => ep.createJournalEntry(classId, body),
    onSuccess: () => inv.journal(classId),
  });
}

export function useUpdateJournalEntry(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.JournalEntryBody> }) => ep.updateJournalEntry(id, body),
    onSuccess: () => inv.journal(classId),
  });
}

export function useDeleteJournalEntry(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteJournalEntry(id),
    onSuccess: () => inv.journal(classId),
  });
}

export function useCreateAnnouncement(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.AnnouncementBody) => ep.createAnnouncement(classId, body),
    onSuccess: () => inv.announcements(classId),
  });
}

export function useUpdateAnnouncement(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.AnnouncementBody> }) => ep.updateAnnouncement(id, body),
    onSuccess: () => inv.announcements(classId),
  });
}

export function useDeleteAnnouncement(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteAnnouncement(id),
    onSuccess: () => inv.announcements(classId),
  });
}

/** Gửi thông báo tới mọi phụ huynh qua Zalo (mẫu `thong_bao_chung`). */
export function useSendAnnouncement(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.sendAnnouncement(id),
    onSuccess: () => Promise.all([inv.announcements(classId), inv.activity(classId)]),
  });
}

export function useCreateLeaveRequest(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.LeaveRequestBody) => ep.createLeaveRequest(classId, body),
    onSuccess: () => inv.leaveRequests(classId),
  });
}

/** Duyệt / từ chối đơn xin phép. */
export function useDecideLeave(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ep.LeaveDecisionBody }) => ep.decideLeaveRequest(id, body),
    onSuccess: () => inv.leaveRequests(classId),
  });
}

export function useDeleteLeaveRequest(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteLeaveRequest(id),
    onSuccess: () => inv.leaveRequests(classId),
  });
}

/** Upsert sổ đầu bài theo (date, period); `remove: true` để xoá tiết. */
export function useSaveLessonLogs(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (entries: ep.LessonLogEntryBody[]) => ep.saveLessonLogs(classId, { entries }),
    onSuccess: () => inv.lessonLogs(classId),
  });
}

// ---------- Cổng phụ huynh (cài đặt phía GVCN) ----------
export function useUpdatePortalSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ep.PortalSettingsBody) => ep.updatePortalSettings(body),
    onSuccess: (data) => {
      qc.setQueryData(keys.portalSettings(), data);
      return qc.invalidateQueries({ queryKey: keys.portalSettings() });
    },
  });
}
