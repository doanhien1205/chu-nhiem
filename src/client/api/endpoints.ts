/**
 * Hàm gọi API có kiểu cho TẤT CẢ endpoint trong docs/DESIGN.md mục 4.
 * Đường dẫn khớp y hệt tài liệu; kiểu dữ liệu lấy từ shared/types (phản hồi) và shared/schemas (yêu cầu).
 */
import type { z } from 'zod';
import type * as S from '../../shared/schemas';
import type {
  Alert,
  AttendanceRecord,
  AttendanceSummaryRow,
  AuthStatus,
  ClassInfo,
  ClassSummary,
  Commendation,
  ConductRow,
  Dashboard,
  DisciplineSummary,
  Guardian,
  ImportResult,
  Message,
  MessageTemplate,
  Period,
  Retest,
  ScoreEntry,
  ScoreSheet,
  Semester,
  SendResult,
  Student,
  StudentReport,
  StudentScoreOverview,
  StudentWithGuardians,
  Subject,
  Violation,
  ViolationType,
  ViolationWithStudent,
  ZaloFollower,
  ZaloStatus,
} from '../../shared/types';
import { api, apiBlob, fileFormData } from './http';
import { ApiClientError } from './http';
import type {
  AppSettings,
  MessageFilters,
  MessagePreview,
  StudentFilters,
  ViolationFilters,
  ZaloOAuthUrl,
  ZaloSyncResult,
  ZaloTestSendResult,
  ZnsTemplateInfo,
} from './types';

// ---------- Kiểu body yêu cầu (dạng *input* của zod: trường có default là tuỳ chọn) ----------
export type ClassBody = z.input<typeof S.classInputSchema>;
export type StudentBody = z.input<typeof S.studentInputSchema>;
export type StudentWithGuardiansBody = z.input<typeof S.studentWithGuardiansInputSchema>;
export type GuardianBody = z.input<typeof S.guardianInputSchema>;
export type SubjectBody = z.input<typeof S.subjectInputSchema>;
export type ScoreEntryBody = z.input<typeof S.scoreEntrySchema>;
export type RetestEntryBody = z.input<typeof S.retestEntrySchema>;
export type ConductEntryBody = z.input<typeof S.conductEntrySchema>;
export type ViolationTypeBody = z.input<typeof S.violationTypeInputSchema>;
export type ViolationBody = z.input<typeof S.violationInputSchema>;
export type ViolationBulkBody = z.input<typeof S.violationBulkInputSchema>;
export type AttendanceDayBody = z.input<typeof S.attendanceDaySchema>;
export type CommendationBody = z.input<typeof S.commendationInputSchema>;
export type MessageTemplateBody = z.input<typeof S.messageTemplateInputSchema>;
export type MessagePreviewBody = z.input<typeof S.messagePreviewSchema>;
export type MessageSendBody = z.input<typeof S.messageSendSchema>;
export type AlertDismissBody = z.input<typeof S.alertDismissSchema>;
export type ZaloConfigBody = z.input<typeof S.zaloConfigSchema>;
export type SettingsUpdateBody = z.input<typeof S.settingsUpdateSchema>;
export type PasswordUpdateBody = z.input<typeof S.passwordUpdateSchema>;
export type LoginBody = z.input<typeof S.loginSchema>;

// ---------- Auth ----------
export const getAuthStatus = () => api<AuthStatus>('/auth/status');
export const login = (password: string) => api<void>('/auth/login', { method: 'POST', json: { password } satisfies LoginBody });
export const logout = () => api<void>('/auth/logout', { method: 'POST' });

// ---------- Classes ----------
export const getClasses = () => api<ClassInfo[]>('/classes');
export const createClass = (body: ClassBody) => api<ClassInfo>('/classes', { method: 'POST', json: body });
/** Lớp hiện tại; trả `null` khi chưa có lớp nào (máy chủ trả 404 hoặc body null). */
export async function getCurrentClass(): Promise<ClassInfo | null> {
  try {
    const res = await api<ClassInfo | null>('/classes/current');
    return res ?? null;
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 404) return null;
    throw e;
  }
}
export const getClass = (id: number) => api<ClassInfo>(`/classes/${id}`);
export const updateClass = (id: number, body: Partial<ClassBody>) =>
  api<ClassInfo>(`/classes/${id}`, { method: 'PUT', json: body });
export const deleteClass = (id: number) => api<void>(`/classes/${id}`, { method: 'DELETE' });
export const setCurrentClass = (id: number) => api<ClassInfo>(`/classes/${id}/current`, { method: 'POST' });

// ---------- Students ----------
export const getStudents = (classId: number, params?: StudentFilters) =>
  api<Student[]>(`/classes/${classId}/students`, { query: { status: params?.status } });
export const createStudent = (classId: number, body: StudentWithGuardiansBody) =>
  api<StudentWithGuardians>(`/classes/${classId}/students`, { method: 'POST', json: body });
export const getStudent = (id: number) => api<StudentWithGuardians>(`/students/${id}`);
export const updateStudent = (id: number, body: Partial<StudentBody>) =>
  api<StudentWithGuardians>(`/students/${id}`, { method: 'PUT', json: body });
export const deleteStudent = (id: number) => api<void>(`/students/${id}`, { method: 'DELETE' });
/** Nhập danh sách học sinh từ tệp .xlsx (multipart, trường `file`). */
export const importStudents = (classId: number, file: File) =>
  api<ImportResult>(`/classes/${classId}/students/import`, { method: 'POST', body: fileFormData(file) });
export const exportStudents = (classId: number) => apiBlob(`/classes/${classId}/students/export.xlsx`);
export const getStudentImportTemplate = () => apiBlob('/students/import-template.xlsx');
export const reorderStudents = (classId: number, ids: number[]) =>
  api<void>(`/classes/${classId}/students/reorder`, { method: 'PUT', json: { ids } });

// ---------- Guardians ----------
export const createGuardian = (studentId: number, body: GuardianBody) =>
  api<Guardian>(`/students/${studentId}/guardians`, { method: 'POST', json: body });
export const updateGuardian = (id: number, body: Partial<GuardianBody>) =>
  api<Guardian>(`/guardians/${id}`, { method: 'PUT', json: body });
export const deleteGuardian = (id: number) => api<void>(`/guardians/${id}`, { method: 'DELETE' });

// ---------- Subjects ----------
export const getSubjects = (classId: number) => api<Subject[]>(`/classes/${classId}/subjects`);
export const createSubject = (classId: number, body: SubjectBody) =>
  api<Subject>(`/classes/${classId}/subjects`, { method: 'POST', json: body });
export const updateSubject = (id: number, body: Partial<SubjectBody>) =>
  api<Subject>(`/subjects/${id}`, { method: 'PUT', json: body });
export const deleteSubject = (id: number) => api<void>(`/subjects/${id}`, { method: 'DELETE' });
/** Tạo bộ môn mặc định THCS theo khối (mặc định lấy khối của lớp). */
export const applyDefaultSubjects = (classId: number, grade?: number) =>
  api<Subject[]>(`/classes/${classId}/subjects/apply-defaults`, { method: 'POST', json: grade ? { grade } : {} });

// ---------- Scores ----------
export const getScoreSheet = (classId: number, subjectId: number, semester: Semester) =>
  api<ScoreSheet>(`/classes/${classId}/scores`, { query: { subjectId, semester } });
/** Upsert hàng loạt; `value: null` (và `level: null`) để xoá ô điểm. */
export const saveScores = (classId: number, entries: Array<ScoreEntry | ScoreEntryBody>) =>
  api<void>(`/classes/${classId}/scores`, { method: 'PUT', json: { entries } });
export const getStudentScores = (studentId: number) => api<StudentScoreOverview>(`/students/${studentId}/scores`);
export const exportScores = (classId: number, semester?: Semester) =>
  apiBlob(`/classes/${classId}/scores/export.xlsx`, { query: { semester } });
/** Nhập điểm từ .xlsx (1 sheet/môn hoặc sheet tổng); `semester` gửi kèm trong form. */
export const importScores = (classId: number, file: File, semester?: Semester) =>
  api<ImportResult>(`/classes/${classId}/scores/import`, { method: 'POST', body: fileFormData(file, { semester }) });
export const getScoreImportTemplate = (classId: number, semester?: Semester) =>
  apiBlob(`/classes/${classId}/scores/import-template.xlsx`, { query: { semester } });

// ---------- Retests ----------
export const getRetests = (classId: number) => api<Retest[]>(`/classes/${classId}/retests`);
export const saveRetests = (classId: number, entries: RetestEntryBody[]) =>
  api<void>(`/classes/${classId}/retests`, { method: 'PUT', json: { entries } });

// ---------- Conduct ----------
export const getConduct = (classId: number) => api<ConductRow[]>(`/classes/${classId}/conduct`);
export const saveConduct = (classId: number, entries: ConductEntryBody[]) =>
  api<void>(`/classes/${classId}/conduct`, { method: 'PUT', json: { entries } });

// ---------- Violation types ----------
/** `classId` null/undefined → danh mục dùng chung; có classId → dùng chung + riêng của lớp. */
export const getViolationTypes = (classId?: number | null) =>
  api<ViolationType[]>('/violation-types', { query: { classId: classId ?? undefined } });
export const createViolationType = (body: ViolationTypeBody) =>
  api<ViolationType>('/violation-types', { method: 'POST', json: body });
export const updateViolationType = (id: number, body: Partial<ViolationTypeBody>) =>
  api<ViolationType>(`/violation-types/${id}`, { method: 'PUT', json: body });
export const deleteViolationType = (id: number) => api<void>(`/violation-types/${id}`, { method: 'DELETE' });
export const applyDefaultViolationTypes = (classId?: number | null) =>
  api<ViolationType[]>('/violation-types/apply-defaults', { method: 'POST', json: { classId: classId ?? null } });

// ---------- Violations ----------
export const getViolations = (classId: number, filters?: ViolationFilters) =>
  api<ViolationWithStudent[]>(`/classes/${classId}/violations`, {
    query: { from: filters?.from, to: filters?.to, studentId: filters?.studentId, severity: filters?.severity },
  });
export const createViolation = (classId: number, body: ViolationBody) =>
  api<Violation>(`/classes/${classId}/violations`, { method: 'POST', json: body });
/** Ghi cùng một lỗi cho nhiều học sinh (body có `studentIds`). */
export const createViolationsBulk = (classId: number, body: ViolationBulkBody) =>
  api<Violation[]>(`/classes/${classId}/violations`, { method: 'POST', json: body });
export const updateViolation = (id: number, body: Partial<ViolationBody>) =>
  api<Violation>(`/violations/${id}`, { method: 'PUT', json: body });
export const deleteViolation = (id: number) => api<void>(`/violations/${id}`, { method: 'DELETE' });
export const getDisciplineSummary = (classId: number, from?: string, to?: string) =>
  api<DisciplineSummary>(`/classes/${classId}/discipline/summary`, { query: { from, to } });

// ---------- Attendance ----------
export const getAttendance = (classId: number, from?: string, to?: string) =>
  api<AttendanceRecord[]>(`/classes/${classId}/attendance`, { query: { from, to } });
/** Lưu điểm danh một ngày; `kind: null` = có mặt (xoá bản ghi nghỉ). */
export const saveAttendance = (classId: number, body: AttendanceDayBody) =>
  api<void>(`/classes/${classId}/attendance`, { method: 'PUT', json: body });
export const getAttendanceSummary = (classId: number) =>
  api<AttendanceSummaryRow[]>(`/classes/${classId}/attendance/summary`);

// ---------- Commendations ----------
export const getCommendations = (classId: number) => api<Commendation[]>(`/classes/${classId}/commendations`);
export const createCommendation = (classId: number, body: CommendationBody) =>
  api<Commendation>(`/classes/${classId}/commendations`, { method: 'POST', json: body });
export const updateCommendation = (id: number, body: Partial<CommendationBody>) =>
  api<Commendation>(`/commendations/${id}`, { method: 'PUT', json: body });
export const deleteCommendation = (id: number) => api<void>(`/commendations/${id}`, { method: 'DELETE' });

// ---------- Summary ----------
export const getClassSummary = (classId: number, period: Period) =>
  api<ClassSummary>(`/classes/${classId}/summary`, { query: { period } });
export const exportSummary = (classId: number, period: Period) =>
  apiBlob(`/classes/${classId}/summary/export.xlsx`, { query: { period } });
export const getStudentReport = (studentId: number, period: Period) =>
  api<StudentReport>(`/students/${studentId}/report`, { query: { period } });

// ---------- Alerts ----------
export const getAlerts = (classId: number, includeDismissed = false) =>
  api<Alert[]>(`/classes/${classId}/alerts`, { query: { includeDismissed: includeDismissed ? 'true' : undefined } });
export const dismissAlert = (body: AlertDismissBody) => api<void>('/alerts/dismiss', { method: 'POST', json: body });
export const undismissAlert = (key: string) => api<void>(`/alerts/dismiss/${encodeURIComponent(key)}`, { method: 'DELETE' });

// ---------- Messages ----------
export const getMessages = (classId: number, filters?: MessageFilters) =>
  api<Message[]>(`/classes/${classId}/messages`, { query: { status: filters?.status, studentId: filters?.studentId } });
export const previewMessage = (body: MessagePreviewBody) =>
  api<MessagePreview>('/messages/preview', { method: 'POST', json: body });
export const sendMessages = (body: MessageSendBody) =>
  api<{ results: SendResult[] }>('/messages/send', { method: 'POST', json: body });
export const markMessageSent = (id: number) => api<Message>(`/messages/${id}/mark-sent`, { method: 'POST' });
export const retryMessage = (id: number) => api<Message>(`/messages/${id}/retry`, { method: 'POST' });
export const getMessageTemplates = () => api<MessageTemplate[]>('/message-templates');
/** Lưu (upsert theo `key`) danh sách mẫu tin. */
export const saveMessageTemplates = (templates: MessageTemplateBody[]) =>
  api<MessageTemplate[]>('/message-templates', { method: 'PUT', json: { templates } });
export const resetMessageTemplates = () =>
  api<MessageTemplate[]>('/message-templates/reset-defaults', { method: 'POST' });

// ---------- Zalo ----------
export const getZaloStatus = () => api<ZaloStatus>('/zalo/status');
export const updateZaloConfig = (body: ZaloConfigBody) => api<ZaloStatus>('/zalo/config', { method: 'PUT', json: body });
export const getZaloOAuthUrl = () => api<ZaloOAuthUrl>('/zalo/oauth/url');
/** URL callback OAuth (trình duyệt được Zalo chuyển hướng tới; không gọi bằng fetch). */
export const zaloOAuthCallbackPath = '/api/zalo/oauth/callback';
export const refreshZaloToken = () => api<ZaloStatus>('/zalo/refresh', { method: 'POST' });
export const syncZaloFollowers = () => api<ZaloSyncResult>('/zalo/followers/sync', { method: 'POST' });
export const getZaloFollowers = () => api<ZaloFollower[]>('/zalo/followers');
export const matchZaloFollower = (userId: string, guardianId: number | null) =>
  api<ZaloFollower>(`/zalo/followers/${encodeURIComponent(userId)}/match`, { method: 'PUT', json: { guardianId } });
export const getZnsTemplates = () => api<ZnsTemplateInfo[]>('/zalo/zns/templates');
export const zaloTestSend = (body: { phone?: string; userId?: string; body: string }) =>
  api<ZaloTestSendResult>('/zalo/test-send', { method: 'POST', json: body });

// ---------- Settings ----------
export const getSettings = () => api<AppSettings>('/settings');
export const updateSettings = (body: SettingsUpdateBody) => api<AppSettings>('/settings', { method: 'PUT', json: body });
/** `next` rỗng = bỏ mật khẩu. */
export const updatePassword = (body: PasswordUpdateBody) => api<void>('/settings/password', { method: 'PUT', json: body });

// ---------- Dashboard ----------
export const getDashboard = (classId: number) => api<Dashboard>(`/classes/${classId}/dashboard`);
