/**
 * Kiểu DTO phía client.
 * - Phần đầu: re-export các DTO đã chuyển vào `src/shared/types.ts` (giữ tương thích).
 * - Phần sau: bộ lọc truy vấn và kiểu phản hồi của các module mở rộng (docs/DESIGN.md mục 9)
 *   mà shared/types chưa khai báo kiểu riêng (`{ results, sentCount }`, week-summary, lesson summary, `{ text }`, `{ ok: true, … }`).
 */
import type {
  ActivityActor,
  Checkin,
  ContactChannel,
  DeviceKind,
  FundTransactionType,
  JournalKind,
  LeaveStatus,
  LessonRating,
  SendResult,
  TimelineKind,
} from '../../shared/types';

export type {
  AppSettings,
  MessagePreview,
  ZaloOAuthUrl,
  ZnsTemplateInfo,
  ZaloSyncResult,
  ZaloTestSendResult,
  OkResult,
  ViolationFilters,
  MessageFilters,
  StudentFilters,
} from '../../shared/types';

// =====================================================================
// Bộ lọc truy vấn (mục 9)
// =====================================================================

/** Khoảng ngày 'YYYY-MM-DD' (bỏ trống = máy chủ tự chọn mặc định) */
export interface DateRangeFilters {
  from?: string;
  to?: string;
}

/** GET /devices/:id/readings?from=&to=&limit= */
export interface DeviceReadingFilters extends DateRangeFilters {
  /** mặc định 200 */
  limit?: number;
}

/** GET /classes/:classId/fund/transactions?from=&to=&type=&category= */
export interface FundTransactionFilters extends DateRangeFilters {
  type?: FundTransactionType;
  category?: string;
}

/** GET /classes/:classId/activity?from=&to=&studentId=&entity=&actor=&limit= */
export interface ActivityFilters extends DateRangeFilters {
  studentId?: number;
  entity?: string;
  actor?: ActivityActor;
  /** mặc định 200 */
  limit?: number;
}

/** GET /students/:id/timeline?from=&to=&kinds= (kinds gửi dạng "a,b,c") */
export interface TimelineFilters extends DateRangeFilters {
  kinds?: TimelineKind[];
}

/** GET /classes/:classId/contact-logs?studentId=&from=&to=&channel= */
export interface ContactLogFilters extends DateRangeFilters {
  studentId?: number;
  channel?: ContactChannel;
}

/** GET /classes/:classId/journal?kind=&from=&to= */
export interface JournalFilters extends DateRangeFilters {
  kind?: JournalKind;
}

/** GET /classes/:classId/leave-requests?status=&from=&to= */
export interface LeaveRequestFilters extends DateRangeFilters {
  status?: LeaveStatus;
}

// =====================================================================
// Phản hồi không có kiểu riêng trong shared/types
// =====================================================================

/** POST /announcements/:id/send */
export interface SendAnnouncementResult {
  results: SendResult[];
  /** tổng số lần đã gửi của thông báo sau khi cộng thêm */
  sentCount: number;
}

/** GET /classes/:classId/journal/week-summary?weekStart= – gợi ý nội dung sinh hoạt lớp */
export interface WeekSummary {
  weekStart: string;
  weekEnd: string;
  /** số vi phạm trong tuần */
  violations: number;
  /** số buổi nghỉ trong tuần */
  absences: number;
  /** số khen thưởng trong tuần */
  commendations: number;
  /** số tiết theo xếp loại sổ đầu bài */
  lessonRatings: Record<LessonRating, number>;
  /** 5 học sinh vi phạm nhiều nhất trong tuần (theo điểm trừ rồi số lượt) */
  topViolations: Array<{ studentId: number; studentName: string; count: number; points: number }>;
  /** học sinh có buổi nghỉ trong tuần (nhiều buổi trước); `count` = tổng buổi, `unexcused` = không phép */
  absentStudents: Array<{ studentId: number; studentName: string; count: number; unexcused: number }>;
}

/** Số tiết theo xếp loại (tiết chưa xếp loại không tính) */
export type LessonRatingCounts = Record<LessonRating, number>;

/** Một dòng thống kê sổ đầu bài theo ngày; `total` = mọi tiết trong ngày, kể cả chưa xếp loại */
export type LessonSummaryDay = { date: string } & LessonRatingCounts & { total: number };

/** Một dòng thống kê sổ đầu bài theo môn (tiết không rõ môn gộp vào "(Chưa rõ môn)") */
export type LessonSummarySubject = { subjectName: string } & LessonRatingCounts & { total: number };

/** GET /classes/:classId/lesson-logs/summary?from=&to= */
export interface LessonSummary {
  from: string;
  to: string;
  byRating: LessonRatingCounts;
  /** ngày tăng dần */
  byDay: LessonSummaryDay[];
  /** tổng tiết giảm dần rồi tên */
  bySubject: LessonSummarySubject[];
}

/** GET /classes/:classId/fund/public-statement?from=&to= – khoảng ngày máy chủ đã dùng (mặc định từ đầu HK1 đến hôm nay) */
export interface FundPublicStatement {
  text: string;
  from: string;
  to: string;
}

/** POST /classes/:classId/organization/auto-groups */
export interface AutoGroupsBody {
  count: number;
}

/** POST /iot/telemetry */
export interface IotTelemetryResult {
  ok: true;
  readingId: number;
}

/** POST /iot/checkin – trùng check-in trong 5 phút → `duplicate: true` (không có `checkin`) */
export type IotCheckinResult = { ok: true; duplicate: true; checkin?: Checkin } | { ok: true; duplicate?: false; checkin: Checkin };

/** GET /iot/ping */
export interface IotPingResult {
  ok: true;
  device: { id: number; name: string; kind: DeviceKind };
}
