/**
 * Hàm gọi API có kiểu cho TẤT CẢ endpoint trong docs/DESIGN.md mục 4 và mục 9.1–9.5
 * (riêng `/portal/*` nằm ở `src/client/portal/api.ts` vì cổng phụ huynh có phiên đăng nhập riêng).
 * Đường dẫn khớp y hệt tài liệu; kiểu dữ liệu lấy từ shared/types (phản hồi) và shared/schemas (yêu cầu);
 * các phản hồi chưa có kiểu riêng nằm trong `./types`.
 */
import type { z } from 'zod';
import type * as S from '../../shared/schemas';
import type {
  ActivityEntry,
  Alert,
  Announcement,
  AttendanceRecord,
  AttendanceSummaryRow,
  AuthStatus,
  Checkin,
  ClassDevice,
  ClassDeviceWithToken,
  ClassInfo,
  ClassOrganization,
  ClassSummary,
  Commendation,
  ConductRow,
  ContactLog,
  Dashboard,
  DeviceReading,
  DisciplineSummary,
  FundItem,
  FundItemStatus,
  FundPayment,
  FundStudentRow,
  FundSummary,
  FundTransaction,
  Guardian,
  ImportResult,
  JournalEntry,
  LeaveRequest,
  LessonLog,
  Message,
  MessageTemplate,
  Period,
  PortalSettings,
  Retest,
  ScoreEntry,
  ScoreSheet,
  SeatingLayout,
  SeatingOverlay,
  Semester,
  SendResult,
  Student,
  StudentReport,
  StudentScoreOverview,
  StudentWithGuardians,
  Subject,
  TimelineItem,
  Violation,
  ViolationType,
  ViolationWithStudent,
  ZaloFollower,
  ZaloStatus,
} from '../../shared/types';
import { api, apiBlob, fileFormData } from './http';
import { ApiClientError } from './http';
import type {
  ActivityFilters,
  AppSettings,
  AutoGroupsBody,
  ContactLogFilters,
  DeviceReadingFilters,
  FundPublicStatement,
  FundTransactionFilters,
  IotCheckinResult,
  IotPingResult,
  IotTelemetryResult,
  JournalFilters,
  LeaveRequestFilters,
  LessonSummary,
  MessageFilters,
  MessagePreview,
  SendAnnouncementResult,
  StudentFilters,
  TimelineFilters,
  ViolationFilters,
  WeekSummary,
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
// Mở rộng (mục 9)
export type SeatingLayoutBody = z.input<typeof S.seatingLayoutInputSchema>;
export type SeatingLayoutUpdateBody = z.input<typeof S.seatingLayoutUpdateSchema>;
export type SeatAssignBody = z.input<typeof S.seatAssignSchema>;
export type SeatSwapBody = z.input<typeof S.seatSwapSchema>;
export type AutoArrangeBody = z.input<typeof S.autoArrangeSchema>;
export type DeviceBody = z.input<typeof S.deviceInputSchema>;
export type TelemetryBody = z.input<typeof S.telemetrySchema>;
export type IotCheckinBody = z.input<typeof S.iotCheckinSchema>;
export type ManualCheckinBody = z.input<typeof S.manualCheckinSchema>;
export type FundItemBody = z.input<typeof S.fundItemInputSchema>;
export type FundPaymentBody = z.input<typeof S.fundPaymentInputSchema>;
export type FundPaymentBulkBody = z.input<typeof S.fundPaymentBulkSchema>;
export type FundTransactionBody = z.input<typeof S.fundTransactionInputSchema>;
export type ContactLogBody = z.input<typeof S.contactLogInputSchema>;
export type JournalEntryBody = z.input<typeof S.journalEntryInputSchema>;
export type AnnouncementBody = z.input<typeof S.announcementInputSchema>;
export type LeaveRequestBody = z.input<typeof S.leaveRequestInputSchema>;
export type LeaveDecisionBody = z.input<typeof S.leaveDecisionSchema>;
export type LessonLogEntryBody = z.input<typeof S.lessonLogEntrySchema>;
export type LessonLogBulkBody = z.input<typeof S.lessonLogBulkSchema>;
export type GroupAssignBody = z.input<typeof S.groupAssignSchema>;
export type PortalSettingsBody = z.input<typeof S.portalSettingsSchema>;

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

// =====================================================================
// Mở rộng (docs/DESIGN.md mục 9) – sơ đồ lớp, thiết bị, quỹ, dấu vết số, sổ chủ nhiệm, cổng phụ huynh
// =====================================================================

// ---------- 9.1 Sơ đồ chỗ ngồi ----------
/** Danh sách sơ đồ của lớp (sơ đồ đang dùng đứng trước). */
export const getSeatingLayouts = (classId: number) => api<SeatingLayout[]>(`/classes/${classId}/seating`);
/** Tạo sơ đồ; thiếu `seats` → máy chủ sinh lưới trống theo `room`; `activate` (mặc định true) → đặt làm sơ đồ đang dùng. */
export const createSeatingLayout = (classId: number, body: SeatingLayoutBody) =>
  api<SeatingLayout>(`/classes/${classId}/seating`, { method: 'POST', json: body });
export const getSeatingLayout = (id: number) => api<SeatingLayout>(`/seating/${id}`);
/** Đổi `room` → máy chủ sinh lại lưới, giữ học sinh còn chỗ hợp lệ. */
export const updateSeatingLayout = (id: number, body: SeatingLayoutUpdateBody) =>
  api<SeatingLayout>(`/seating/${id}`, { method: 'PUT', json: body });
export const deleteSeatingLayout = (id: number) => api<void>(`/seating/${id}`, { method: 'DELETE' });
export const activateSeatingLayout = (id: number) => api<SeatingLayout>(`/seating/${id}/activate`, { method: 'POST' });
/** Gán/bỏ 1 chỗ (`studentId: null` = bỏ); học sinh đang ở chỗ khác thì được chuyển. */
export const assignSeat = (id: number, body: SeatAssignBody) =>
  api<SeatingLayout>(`/seating/${id}/assign`, { method: 'POST', json: body });
export const swapSeats = (id: number, body: SeatSwapBody) => api<SeatingLayout>(`/seating/${id}/swap`, { method: 'POST', json: body });
/** Tự xếp chỗ; thiếu chỗ → 400 `not_enough_seats`. */
export const autoArrange = (id: number, body: AutoArrangeBody) =>
  api<SeatingLayout>(`/seating/${id}/auto-arrange`, { method: 'POST', json: body });
/** Nhân bản sơ đồ → bản sao (tên thêm " (bản sao)"). */
export const duplicateSeatingLayout = (id: number) => api<SeatingLayout>(`/seating/${id}/duplicate`, { method: 'POST' });
/** Trạng thái từng học sinh active để phủ lên sơ đồ (mặc định hôm nay). */
export const getSeatingOverlay = (classId: number, date?: string) =>
  api<SeatingOverlay>(`/classes/${classId}/seating/overlay`, { query: { date } });

// ---------- 9.1 Thiết bị / camera ----------
export const getDevices = (classId: number) => api<ClassDevice[]>(`/classes/${classId}/devices`);
/** 201 – phản hồi kèm `token` đầy đủ (chỉ hiện một lần). */
export const createDevice = (classId: number, body: DeviceBody) =>
  api<ClassDeviceWithToken>(`/classes/${classId}/devices`, { method: 'POST', json: body });
export const updateDevice = (id: number, body: Partial<DeviceBody>) => api<ClassDevice>(`/devices/${id}`, { method: 'PUT', json: body });
export const deleteDevice = (id: number) => api<void>(`/devices/${id}`, { method: 'DELETE' });
export const regenerateDeviceToken = (id: number) => api<ClassDeviceWithToken>(`/devices/${id}/regenerate-token`, { method: 'POST' });
/** Dữ liệu đo (mới nhất trước, `limit` mặc định 200). */
export const getDeviceReadings = (id: number, filters?: DeviceReadingFilters) =>
  api<DeviceReading[]>(`/devices/${id}/readings`, { query: { from: filters?.from, to: filters?.to, limit: filters?.limit } });

// ---------- 9.1 Check-in ----------
export const getCheckins = (classId: number, date?: string) => api<Checkin[]>(`/classes/${classId}/checkins`, { query: { date } });
/** GVCN ghi nhận check-in thủ công cho nhiều học sinh. */
export const createCheckins = (classId: number, body: ManualCheckinBody) =>
  api<Checkin[]>(`/classes/${classId}/checkins`, { method: 'POST', json: body });
export const deleteCheckin = (id: number) => api<void>(`/checkins/${id}`, { method: 'DELETE' });

// ---------- 9.1 IoT (công khai, xác thực bằng header X-Device-Token) ----------
const deviceHeaders = (token: string): HeadersInit => ({ 'X-Device-Token': token });
/** Thiết bị gửi số đo; cập nhật `lastSeenAt`. Thiết bị không active → 403. */
export const iotTelemetry = (token: string, body: TelemetryBody) =>
  api<IotTelemetryResult>('/iot/telemetry', { method: 'POST', json: body, headers: deviceHeaders(token) });
/** Check-in từ thiết bị (tìm học sinh theo `studentCode` trong lớp của thiết bị). */
export const iotCheckin = (token: string, body: IotCheckinBody) =>
  api<IotCheckinResult>('/iot/checkin', { method: 'POST', json: body, headers: deviceHeaders(token) });
export const iotPing = (token: string) => api<IotPingResult>('/iot/ping', { headers: deviceHeaders(token) });

// ---------- 9.2 Quỹ lớp ----------
export const getFundSummary = (classId: number) => api<FundSummary>(`/classes/${classId}/fund/summary`);
export const getFundItems = (classId: number, includeInactive = false) =>
  api<FundItem[]>(`/classes/${classId}/fund/items`, { query: { includeInactive: includeInactive ? 'true' : undefined } });
export const createFundItem = (classId: number, body: FundItemBody) =>
  api<FundItem>(`/classes/${classId}/fund/items`, { method: 'POST', json: body });
export const updateFundItem = (id: number, body: Partial<FundItemBody>) => api<FundItem>(`/fund/items/${id}`, { method: 'PUT', json: body });
/** 409 nếu đã có nộp tiền; `force` = xoá kèm các lần nộp. */
export const deleteFundItem = (id: number, force = false) =>
  api<void>(`/fund/items/${id}`, { method: 'DELETE', query: { force: force ? 1 : undefined } });
export const getFundItemStatus = (id: number) => api<FundItemStatus>(`/fund/items/${id}/status`);
/** Ghi nhận một lần nộp (tự tạo giao dịch `thu` liên kết). */
export const recordPayment = (itemId: number, body: FundPaymentBody) =>
  api<FundPayment>(`/fund/items/${itemId}/payments`, { method: 'POST', json: body });
/** Ghi nhận nộp tiền cho nhiều học sinh cùng lúc (body có `studentIds`). */
export const recordPaymentsBulk = (itemId: number, body: FundPaymentBulkBody) =>
  api<FundPayment[]>(`/fund/items/${itemId}/payments`, { method: 'POST', json: body });
/** Xoá lần nộp → xoá luôn giao dịch liên kết. */
export const deleteFundPayment = (id: number) => api<void>(`/fund/payments/${id}`, { method: 'DELETE' });
/** Ma trận học sinh × khoản thu đang hoạt động. */
export const getFundStudents = (classId: number) => api<FundStudentRow[]>(`/classes/${classId}/fund/students`);
/** Sổ quỹ (ngày giảm dần). */
export const getFundTransactions = (classId: number, filters?: FundTransactionFilters) =>
  api<FundTransaction[]>(`/classes/${classId}/fund/transactions`, {
    query: { from: filters?.from, to: filters?.to, type: filters?.type, category: filters?.category },
  });
export const createFundTransaction = (classId: number, body: FundTransactionBody) =>
  api<FundTransaction>(`/classes/${classId}/fund/transactions`, { method: 'POST', json: body });
/** Giao dịch tự sinh từ nộp tiền không sửa/xoá trực tiếp → 409 `linked_payment`. */
export const updateFundTransaction = (id: number, body: Partial<FundTransactionBody>) =>
  api<FundTransaction>(`/fund/transactions/${id}`, { method: 'PUT', json: body });
export const deleteFundTransaction = (id: number) => api<void>(`/fund/transactions/${id}`, { method: 'DELETE' });
/** Xuất Excel: sheet SoQuy, KhoanThu (ma trận), TongHop. */
export const exportFund = (classId: number) => apiBlob(`/classes/${classId}/fund/export.xlsx`);
/** Nội dung công khai quỹ (gửi Zalo bằng mẫu `thong_bao_chung`). */
export const getFundPublicStatement = (classId: number, from?: string, to?: string) =>
  api<FundPublicStatement>(`/classes/${classId}/fund/public-statement`, { query: { from, to } });

// ---------- 9.3 Dấu vết số ----------
/** Nhật ký hoạt động của lớp (mới nhất trước, `limit` mặc định 200). */
export const getActivity = (classId: number, filters?: ActivityFilters) =>
  api<ActivityEntry[]>(`/classes/${classId}/activity`, {
    query: {
      from: filters?.from,
      to: filters?.to,
      studentId: filters?.studentId,
      entity: filters?.entity,
      actor: filters?.actor,
      limit: filters?.limit,
    },
  });
/** Dòng thời gian học sinh (gộp nhiều nguồn, mới nhất trước); `kinds` gửi dạng "a,b,c". */
export const getStudentTimeline = (studentId: number, filters?: TimelineFilters) =>
  api<TimelineItem[]>(`/students/${studentId}/timeline`, {
    query: { from: filters?.from, to: filters?.to, kinds: filters?.kinds?.length ? filters.kinds.join(',') : undefined },
  });
export const getContactLogs = (classId: number, filters?: ContactLogFilters) =>
  api<ContactLog[]>(`/classes/${classId}/contact-logs`, {
    query: { studentId: filters?.studentId, from: filters?.from, to: filters?.to, channel: filters?.channel },
  });
export const createContactLog = (studentId: number, body: ContactLogBody) =>
  api<ContactLog>(`/students/${studentId}/contact-logs`, { method: 'POST', json: body });
export const updateContactLog = (id: number, body: Partial<ContactLogBody>) =>
  api<ContactLog>(`/contact-logs/${id}`, { method: 'PUT', json: body });
export const deleteContactLog = (id: number) => api<void>(`/contact-logs/${id}`, { method: 'DELETE' });
/** Tổ chức lớp: ban cán sự + các tổ. */
export const getOrganization = (classId: number) => api<ClassOrganization>(`/classes/${classId}/organization`);
export const saveOrganization = (classId: number, body: GroupAssignBody) =>
  api<ClassOrganization>(`/classes/${classId}/organization`, { method: 'PUT', json: body });
/** Chia tổ đều theo thứ tự tên (xen kẽ nam/nữ). */
export const autoGroups = (classId: number, count: number) =>
  api<ClassOrganization>(`/classes/${classId}/organization/auto-groups`, { method: 'POST', json: { count } satisfies AutoGroupsBody });

// ---------- 9.4 Sổ chủ nhiệm ----------
export const getJournal = (classId: number, filters?: JournalFilters) =>
  api<JournalEntry[]>(`/classes/${classId}/journal`, { query: { kind: filters?.kind, from: filters?.from, to: filters?.to } });
export const createJournalEntry = (classId: number, body: JournalEntryBody) =>
  api<JournalEntry>(`/classes/${classId}/journal`, { method: 'POST', json: body });
export const updateJournalEntry = (id: number, body: Partial<JournalEntryBody>) =>
  api<JournalEntry>(`/journal/${id}`, { method: 'PUT', json: body });
export const deleteJournalEntry = (id: number) => api<void>(`/journal/${id}`, { method: 'DELETE' });
/** Gợi ý nội dung sinh hoạt lớp (mặc định tuần hiện tại). */
export const getWeekSummary = (classId: number, weekStart?: string) =>
  api<WeekSummary>(`/classes/${classId}/journal/week-summary`, { query: { weekStart } });

// ---------- 9.4 Thông báo lớp ----------
/** Ghim trước, mới trước. */
export const getAnnouncements = (classId: number, includeExpired = false) =>
  api<Announcement[]>(`/classes/${classId}/announcements`, { query: { includeExpired: includeExpired ? 'true' : undefined } });
export const createAnnouncement = (classId: number, body: AnnouncementBody) =>
  api<Announcement>(`/classes/${classId}/announcements`, { method: 'POST', json: body });
export const updateAnnouncement = (id: number, body: Partial<AnnouncementBody>) =>
  api<Announcement>(`/announcements/${id}`, { method: 'PUT', json: body });
export const deleteAnnouncement = (id: number) => api<void>(`/announcements/${id}`, { method: 'DELETE' });
/** Gửi tới mọi phụ huynh (notify) qua mẫu `thong_bao_chung`; tăng `sentCount`. */
export const sendAnnouncement = (id: number) => api<SendAnnouncementResult>(`/announcements/${id}/send`, { method: 'POST' });

// ---------- 9.4 Xin phép nghỉ ----------
export const getLeaveRequests = (classId: number, filters?: LeaveRequestFilters) =>
  api<LeaveRequest[]>(`/classes/${classId}/leave-requests`, { query: { status: filters?.status, from: filters?.from, to: filters?.to } });
/** GVCN ghi nhận đơn; `approve` (mặc định true) → duyệt luôn và tạo chuyên cần `co_phep`. */
export const createLeaveRequest = (classId: number, body: LeaveRequestBody) =>
  api<LeaveRequest>(`/classes/${classId}/leave-requests`, { method: 'POST', json: body });
/** Duyệt / từ chối đơn (duyệt → tạo bản ghi chuyên cần). */
export const decideLeaveRequest = (id: number, body: LeaveDecisionBody) =>
  api<LeaveRequest>(`/leave-requests/${id}/decide`, { method: 'POST', json: body });
export const deleteLeaveRequest = (id: number) => api<void>(`/leave-requests/${id}`, { method: 'DELETE' });

// ---------- 9.4 Sổ đầu bài ----------
/** Mặc định tuần hiện tại. */
export const getLessonLogs = (classId: number, from?: string, to?: string) =>
  api<LessonLog[]>(`/classes/${classId}/lesson-logs`, { query: { from, to } });
/** Upsert theo (date, period); `remove: true` → xoá tiết. */
export const saveLessonLogs = (classId: number, body: LessonLogBulkBody) =>
  api<LessonLog[]>(`/classes/${classId}/lesson-logs`, { method: 'PUT', json: body });
export const getLessonSummary = (classId: number, from?: string, to?: string) =>
  api<LessonSummary>(`/classes/${classId}/lesson-logs/summary`, { query: { from, to } });

// ---------- 9.5 Cổng phụ huynh – cài đặt phía GVCN ----------
export const getPortalSettings = () => api<PortalSettings>('/portal-settings');
export const updatePortalSettings = (body: PortalSettingsBody) => api<PortalSettings>('/portal-settings', { method: 'PUT', json: body });
