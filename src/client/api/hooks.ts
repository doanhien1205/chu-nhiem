/**
 * Hook TanStack Query cho các truy vấn/mutation hay dùng.
 * Mọi hook theo lớp nhận `classId` có thể null/undefined → tự tắt (`enabled: false`).
 */
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import type { Period, ScoreEntry, Semester } from '../../shared/types';
import * as ep from './endpoints';
import { keys } from './keys';
import type { MessageFilters, StudentFilters, ViolationFilters } from './types';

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
