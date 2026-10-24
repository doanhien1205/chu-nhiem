/**
 * Kiểu dữ liệu dùng chung giữa client và server (hợp đồng API).
 * Mọi ngày tháng dạng 'YYYY-MM-DD'; mọi thời điểm dạng ISO 8601.
 */

// ---------- Hằng kiểu ----------
export type Semester = 1 | 2;
/** Kì đánh giá: học kì I, học kì II, cả năm */
export type Period = 'hk1' | 'hk2' | 'year';
/** Hình thức đánh giá môn học (TT22 Điều 5): điểm số hoặc nhận xét */
export type SubjectKind = 'score' | 'comment';
/** Đạt / Chưa đạt (môn nhận xét) */
export type CommentLevel = 'D' | 'CD';
/** Loại điểm: thường xuyên, giữa kì, cuối kì */
export type ScoreKind = 'tx' | 'gk' | 'ck';
/** 4 mức kết quả học tập / rèn luyện: Tốt, Khá, Đạt, Chưa đạt */
export type Level4 = 'T' | 'K' | 'D' | 'CD';
export type Gender = 'nam' | 'nu' | 'khac';
export type StudentStatus = 'active' | 'transferred_out' | 'dropped';
export type GuardianRelation = 'bo' | 'me' | 'ong' | 'ba' | 'nguoi_giam_ho' | 'khac';
/** Mức độ vi phạm theo TT19/2025 Điều 12: nhe = mức độ 1 (tác hại đến bản thân), vua = mức độ 2 (ảnh hưởng nhóm/lớp), nang = mức độ 3 (ảnh hưởng nhà trường) */
export type Severity = 'nhe' | 'vua' | 'nang';
/** Biện pháp kỷ luật THCS theo TT19/2025 (+ khác) */
export type Measure = 'nhac_nho' | 'phe_binh' | 'tu_kiem_diem' | 'khac';
export type AttendanceSession = 'sang' | 'chieu';
export type AttendanceKind = 'co_phep' | 'khong_phep';
export type CommendationKind = 'tuyen_duong_lop' | 'tuyen_duong_truong' | 'giay_khen' | 'thu_khen' | 'khac';
export type Channel = 'mock' | 'manual' | 'oa' | 'zns';
export type MessageStatus = 'pending' | 'sent' | 'failed' | 'manual_pending';
export type AlertSeverity = 'info' | 'warning' | 'danger';
export type RewardTitle = 'xuat_sac' | 'gioi';
export type PromotionStatus =
  | 'len_lop'
  | 'kiem_tra_lai'
  | 'ren_luyen_he'
  | 'kiem_tra_lai_va_ren_luyen_he'
  | 'o_lai_lop'
  | 'chua_du_du_lieu';

// ---------- Thực thể ----------
export interface ClassInfo {
  id: number;
  name: string;
  grade: number; // 6..9
  schoolYear: string; // '2026-2027'
  schoolName: string;
  teacherName: string;
  teacherPhone: string;
  hk1Start: string;
  hk1End: string;
  hk2Start: string;
  hk2End: string;
  isCurrent: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: number;
  classId: number;
  code: string;
  fullName: string;
  dob: string | null;
  gender: Gender;
  ethnicity: string;
  address: string;
  status: StudentStatus;
  joinedAt: string | null;
  leftAt: string | null;
  /** Mã môn được miễn học (vd ['GDTC']) – loại khỏi xét kết quả học tập */
  exemptSubjectCodes: string[];
  note: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Guardian {
  id: number;
  studentId: number;
  name: string;
  relation: GuardianRelation;
  phone: string;
  zaloPhone: string;
  zaloUserId: string | null;
  isPrimary: boolean;
  notify: boolean;
  note: string;
}

export interface StudentWithGuardians extends Student {
  guardians: Guardian[];
}

export interface Subject {
  id: number;
  classId: number;
  code: string;
  name: string;
  shortName: string;
  kind: SubjectKind;
  periodsPerYear: number;
  /** Số ĐĐGtx mỗi học kì (suy từ số tiết theo TT22 Điều 6, có thể sửa) */
  txCount: number;
  /** Nhóm môn (vd Âm nhạc + Mĩ thuật → 'NT' Nghệ thuật) */
  groupCode: string | null;
  teacherName: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ScoreRecord {
  id: number;
  studentId: number;
  subjectId: number;
  semester: Semester;
  kind: ScoreKind;
  seq: number;
  value: number | null;
  level: CommentLevel | null;
  note: string;
  updatedAt: string;
}

/** Một ô điểm gửi lên để upsert; value và level cùng null → xoá */
export interface ScoreEntry {
  studentId: number;
  subjectId: number;
  semester: Semester;
  kind: ScoreKind;
  seq: number;
  value?: number | null;
  level?: CommentLevel | null;
  note?: string;
}

export interface Retest {
  id: number;
  studentId: number;
  subjectId: number;
  value: number | null;
  level: CommentLevel | null;
  date: string | null;
  note: string;
}

export interface ConductAssessment {
  id: number;
  studentId: number;
  /** 1, 2 hoặc 0 = rèn luyện lại trong hè */
  semester: 0 | 1 | 2;
  level: Level4;
  comment: string;
  updatedAt: string;
}

export interface ViolationType {
  id: number;
  classId: number | null;
  code: string;
  name: string;
  points: number;
  severity: Severity;
  isActive: boolean;
  sortOrder: number;
}

export interface Violation {
  id: number;
  studentId: number;
  typeId: number | null;
  date: string;
  title: string;
  description: string;
  points: number;
  severity: Severity;
  measure: Measure | null;
  measureBy: string;
  measureNote: string;
  /** Hoạt động hỗ trợ khắc phục (TT19/2025 Điều 16) */
  supportActivities: string;
  /** Người ghi nhận */
  reporter: string;
  parentNotifiedAt: string | null;
  /** Gia đình đã xác nhận bản tự kiểm điểm */
  familyConfirmedAt: string | null;
  /** Đã hoàn thành chấp hành biện pháp kỷ luật */
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ViolationWithStudent extends Violation {
  studentName: string;
  typeName: string | null;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  date: string;
  session: AttendanceSession;
  kind: AttendanceKind;
  reason: string;
  createdAt: string;
}

export interface Commendation {
  id: number;
  studentId: number;
  date: string;
  kind: CommendationKind;
  title: string;
  points: number;
  note: string;
}

export interface MessageTemplate {
  id: number;
  key: string;
  name: string;
  body: string;
  znsTemplateId: string;
  /** map tên tham số ZNS → biểu thức/placeholder của ứng dụng */
  znsParamMap: Record<string, string>;
  isSystem: boolean;
}

export interface Message {
  id: number;
  studentId: number | null;
  guardianId: number | null;
  recipientName: string;
  recipientPhone: string;
  recipientZaloUserId: string | null;
  channel: Channel;
  templateKey: string | null;
  body: string;
  status: MessageStatus;
  providerMessageId: string | null;
  error: string | null;
  deepLink: string | null;
  relatedType: string | null;
  relatedId: number | null;
  createdAt: string;
  sentAt: string | null;
}

export interface ZaloFollower {
  userId: string;
  displayName: string;
  avatar: string;
  phone: string;
  guardianId: number | null;
  syncedAt: string;
}

// ---------- Kết quả tính toán (domain) ----------
export interface SubjectSemesterResult {
  subjectId: number;
  code: string;
  name: string;
  kind: SubjectKind;
  semester: Semester;
  /** ĐTBmhk (môn điểm số) */
  average: number | null;
  /** Đ/CĐ (môn nhận xét) */
  level: CommentLevel | null;
  /** đủ số lần đánh giá chưa */
  complete: boolean;
  /** các cột còn thiếu, vd ['tx2','ck'] */
  missing: string[];
  tx: Array<number | CommentLevel | null>;
  gk: number | CommentLevel | null;
  ck: number | CommentLevel | null;
}

export interface SubjectYearResult {
  subjectId: number;
  code: string;
  name: string;
  kind: SubjectKind;
  hk1: number | CommentLevel | null;
  hk2: number | CommentLevel | null;
  /** ĐTBmcn hoặc Đ/CĐ cả năm (đã thay bằng kiểm tra lại nếu có) */
  year: number | CommentLevel | null;
  /** ĐTBmcn trước kiểm tra lại */
  yearBeforeRetest: number | CommentLevel | null;
  retest: number | CommentLevel | null;
  complete: boolean;
}

export interface AcademicCounts {
  scoreSubjects: number;
  commentSubjects: number;
  ge8: number;
  ge65: number;
  ge5: number;
  lt35: number;
  commentCD: number;
  allCommentD: boolean;
}

export interface AcademicResult {
  period: Period;
  /** mức cuối cùng (sau điều chỉnh); null khi chưa đủ dữ liệu */
  level: Level4 | null;
  rawLevel: Level4 | null;
  adjusted: boolean;
  adjustedBySubjectId: number | null;
  adjustedBySubjectName: string | null;
  complete: boolean;
  counts: AcademicCounts;
  /** môn kéo mức xuống (ĐTB thấp hoặc CĐ) */
  weakSubjects: Array<{ subjectId: number; name: string; value: number | CommentLevel | null }>;
  explanation: string[];
}

export interface ConductResult {
  hk1: Level4 | null;
  hk2: Level4 | null;
  summer: Level4 | null;
  /** cả năm suy từ HK1, HK2 (TT22 Điều 8) – chưa tính rèn luyện hè */
  year: Level4 | null;
  /** cả năm sau khi rèn luyện lại trong hè (nếu có) */
  final: Level4 | null;
}

export interface PromotionResult {
  status: PromotionStatus;
  absences: number;
  absenceLimit: number;
  retestSubjects: Array<{ subjectId: number; name: string; value: number | CommentLevel | null }>;
  reasons: string[];
}

export interface Alert {
  key: string;
  type: string;
  severity: AlertSeverity;
  studentId: number;
  studentName: string;
  title: string;
  detail: string;
  /** mẫu tin nhắn gợi ý */
  templateKey: string | null;
  params: Record<string, string>;
  date: string;
  dismissed: boolean;
  dismissedNote?: string;
}

export interface AlertThresholds {
  lowScore: number; // 5.0
  dangerScore: number; // 3.5
  absenceInfo: number; // 10
  absenceWarning: number; // 20
  absenceDanger: number; // 30
  absenceLimit: number; // 45
  unexcusedIn30Days: number; // 3
  violationsIn30Days: number; // 3
  sameViolationIn30Days: number; // 2
  conductPointsDrop: number; // 30
}

export interface ThiDuaConfig {
  basePoints: number; // 100
  /** 1 = thứ Hai */
  weekStartsOn: 0 | 1;
}

// ---------- DTO tổng hợp ----------
export interface ScoreSheetRow {
  studentId: number;
  studentCode: string;
  studentName: string;
  exempt: boolean;
  tx: Array<number | CommentLevel | null>;
  gk: number | CommentLevel | null;
  ck: number | CommentLevel | null;
  average: number | null;
  level: CommentLevel | null;
  complete: boolean;
  missing: string[];
}

export interface ScoreSheet {
  subject: Subject;
  semester: Semester;
  rows: ScoreSheetRow[];
  stats: {
    count: number;
    averageOfAverages: number | null;
    below5: number;
    ge8: number;
  };
}

export interface StudentScoreOverview {
  student: Student;
  subjects: Subject[];
  semesters: Record<'1' | '2', SubjectSemesterResult[]>;
  year: SubjectYearResult[];
  academic: Record<Period, AcademicResult>;
}

export interface ConductRow {
  studentId: number;
  studentCode: string;
  studentName: string;
  hk1: ConductAssessment | null;
  hk2: ConductAssessment | null;
  summer: ConductAssessment | null;
  result: ConductResult;
  suggestion: { hk1: Level4 | null; hk2: Level4 | null; reason: string };
  stats: {
    violations: Record<'1' | '2', number>;
    violationPoints: Record<'1' | '2', number>;
    commendations: Record<'1' | '2', number>;
    absences: Record<'1' | '2', number>;
  };
}

export interface SummaryRow {
  studentId: number;
  studentCode: string;
  studentName: string;
  gender: Gender;
  status: StudentStatus;
  /** theo subjectId: ĐTB (hoặc Đ/CĐ) của kì đang xem */
  subjectValues: Record<string, number | CommentLevel | null>;
  academic: AcademicResult;
  conduct: Level4 | null;
  reward: RewardTitle | null;
  promotion: PromotionResult | null;
  absences: number;
  violations: number;
  commendations: number;
}

export interface ClassSummary {
  classInfo: ClassInfo;
  period: Period;
  subjects: Subject[];
  rows: SummaryRow[];
  distribution: {
    academic: Record<Level4 | 'none', number>;
    conduct: Record<Level4 | 'none', number>;
    rewards: Record<RewardTitle, number>;
    promotion: Record<PromotionStatus, number>;
  };
  subjectStats: Array<{
    subjectId: number;
    name: string;
    kind: SubjectKind;
    average: number | null;
    ge8: number;
    ge65: number;
    ge5: number;
    lt5: number;
    cd: number;
  }>;
}

export interface StudentReport {
  classInfo: ClassInfo;
  period: Period;
  student: StudentWithGuardians;
  subjects: SubjectSemesterResult[] | SubjectYearResult[];
  academic: AcademicResult;
  conduct: ConductResult;
  conductComment: string;
  reward: RewardTitle | null;
  promotion: PromotionResult | null;
  absences: { total: number; excused: number; unexcused: number };
  violations: Violation[];
  commendations: Commendation[];
  generatedAt: string;
}

export interface DisciplineSummary {
  from: string;
  to: string;
  byStudent: Array<{
    studentId: number;
    studentName: string;
    violations: number;
    points: number;
    commendationPoints: number;
    thiDuaPoints: number;
    rank: number;
  }>;
  byType: Array<{ typeId: number | null; name: string; count: number; points: number }>;
  byWeek: Array<{ weekStart: string; weekEnd: string; violations: number; points: number }>;
}

export interface AttendanceSummaryRow {
  studentId: number;
  studentName: string;
  total: number;
  excused: number;
  unexcused: number;
  remainingTo45: number;
  bySemester: Record<'1' | '2', number>;
}

export interface Dashboard {
  classInfo: ClassInfo | null;
  studentCount: number;
  today: string;
  alerts: Record<AlertSeverity, number>;
  violationsThisWeek: number;
  absencesToday: number;
  pendingMessages: number;
  weekThiDua: DisciplineSummary['byStudent'];
  recentViolations: ViolationWithStudent[];
  topAlerts: Alert[];
  currentSemester: Semester;
}

export interface SendResult {
  messageId: number;
  studentId: number | null;
  recipientName: string;
  status: MessageStatus;
  channel: Channel;
  deepLink: string | null;
  error: string | null;
}

export interface ZaloStatus {
  provider: Channel;
  oa: {
    configured: boolean;
    appId: string;
    oaId: string;
    hasAccessToken: boolean;
    hasRefreshToken: boolean;
    expiresAt: string | null;
    oaName: string | null;
    hasAppSecret: boolean;
    hasOaSecretKey: boolean;
    /** URL webhook cần khai báo trên Zalo for Developers */
    webhookUrl: string;
    /** redirect_uri cần khai báo cho OAuth */
    redirectUri: string;
  };
  zns: { enabled: boolean };
  followers: number;
  matchedFollowers: number;
}

export interface AuthStatus {
  requiresPassword: boolean;
  authenticated: boolean;
}

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}

// ---------- DTO bổ sung (dùng chung client/server) ----------
/** GET /settings */
export interface AppSettings {
  alertThresholds: AlertThresholds;
  thiDua: ThiDuaConfig;
  zalo: {
    provider: Channel;
    oa: {
      appId: string;
      oaId: string;
      hasAppSecret: boolean;
      hasOaSecretKey: boolean;
      hasAccessToken: boolean;
      hasRefreshToken: boolean;
      expiresAt: string | null;
      oaName: string | null;
    };
    zns: { enabled: boolean };
  };
  security: { hasPassword: boolean; passwordFromEnv: boolean };
}

/** POST /messages/preview */
export interface MessagePreview {
  body: string;
  recipients: Array<{
    guardianId: number;
    name: string;
    relation: GuardianRelation;
    phone: string;
    zaloPhone: string;
    zaloUserId: string | null;
    notify: boolean;
    isPrimary: boolean;
  }>;
}

/** GET /zalo/oauth/url */
export interface ZaloOAuthUrl {
  url: string;
  state: string;
}

/** GET /zalo/zns/templates */
export interface ZnsTemplateInfo {
  templateId: string;
  templateName: string;
  status: string;
  params: Array<{ name: string; type?: string; require?: boolean }>;
}

/** POST /zalo/followers/sync */
export interface ZaloSyncResult {
  total: number;
  matched: number;
}

/** POST /zalo/test-send */
export type ZaloTestSendResult = Pick<SendResult, 'status' | 'channel' | 'deepLink' | 'error'>;

export interface OkResult {
  ok: true;
}

/** Bộ lọc danh sách vi phạm */
export interface ViolationFilters {
  from?: string;
  to?: string;
  studentId?: number;
  severity?: Severity;
}

/** Bộ lọc lịch sử tin nhắn */
export interface MessageFilters {
  status?: MessageStatus;
  studentId?: number;
}

/** Bộ lọc danh sách học sinh */
export interface StudentFilters {
  status?: StudentStatus | 'all';
  q?: string;
}
