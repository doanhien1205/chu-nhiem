import type {
  AlertSeverity,
  AttendanceKind,
  Channel,
  CommendationKind,
  CommentLevel,
  Gender,
  GuardianRelation,
  Level4,
  Measure,
  MessageStatus,
  Period,
  PromotionStatus,
  RewardTitle,
  ScoreKind,
  Severity,
  StudentStatus,
  SubjectKind,
} from './types';

export const LEVEL4_LABEL: Record<Level4, string> = { T: 'Tốt', K: 'Khá', D: 'Đạt', CD: 'Chưa đạt' };
export const LEVEL4_ORDER: Level4[] = ['T', 'K', 'D', 'CD'];
export const LEVEL4_RANK: Record<Level4, number> = { T: 3, K: 2, D: 1, CD: 0 };
export const COMMENT_LABEL: Record<CommentLevel, string> = { D: 'Đ', CD: 'CĐ' };
export const COMMENT_LABEL_FULL: Record<CommentLevel, string> = { D: 'Đạt', CD: 'Chưa đạt' };
export const SUBJECT_KIND_LABEL: Record<SubjectKind, string> = { score: 'Nhận xét kết hợp điểm số', comment: 'Nhận xét (Đ/CĐ)' };
export const SCORE_KIND_LABEL: Record<ScoreKind, string> = { tx: 'ĐĐGtx', gk: 'ĐĐGgk', ck: 'ĐĐGck' };
export const PERIOD_LABEL: Record<Period, string> = { hk1: 'Học kì I', hk2: 'Học kì II', year: 'Cả năm' };
export const GENDER_LABEL: Record<Gender, string> = { nam: 'Nam', nu: 'Nữ', khac: 'Khác' };
export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  active: 'Đang học',
  transferred_out: 'Chuyển trường',
  dropped: 'Thôi học',
};
export const GUARDIAN_RELATION_LABEL: Record<GuardianRelation, string> = {
  bo: 'Bố',
  me: 'Mẹ',
  ong: 'Ông',
  ba: 'Bà',
  nguoi_giam_ho: 'Người giám hộ',
  khac: 'Khác',
};
/** Mức độ vi phạm theo TT19/2025 Điều 12 khoản 2 */
export const SEVERITY_LABEL: Record<Severity, string> = {
  nhe: 'Mức độ 1 – tác hại đến bản thân',
  vua: 'Mức độ 2 – ảnh hưởng nhóm, lớp',
  nang: 'Mức độ 3 – ảnh hưởng nhà trường',
};
export const SEVERITY_SHORT_LABEL: Record<Severity, string> = { nhe: 'Mức 1', vua: 'Mức 2', nang: 'Mức 3' };
export const MEASURE_LABEL: Record<Measure, string> = {
  nhac_nho: 'Nhắc nhở',
  phe_binh: 'Phê bình',
  tu_kiem_diem: 'Yêu cầu viết bản tự kiểm điểm',
  khac: 'Khác',
};
export const ATTENDANCE_KIND_LABEL: Record<AttendanceKind, string> = { co_phep: 'Có phép', khong_phep: 'Không phép' };
export const COMMENDATION_KIND_LABEL: Record<CommendationKind, string> = {
  tuyen_duong_lop: 'Tuyên dương trước lớp',
  tuyen_duong_truong: 'Tuyên dương trước toàn trường',
  giay_khen: 'Giấy khen của Hiệu trưởng',
  thu_khen: 'Thư khen',
  khac: 'Hình thức khác',
};
export const CHANNEL_LABEL: Record<Channel, string> = {
  mock: 'Giả lập (demo)',
  manual: 'Gửi thủ công qua Zalo cá nhân',
  oa: 'Zalo Official Account',
  zns: 'Zalo ZNS (tin theo mẫu)',
};
export const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = {
  pending: 'Đang gửi',
  sent: 'Đã gửi',
  failed: 'Lỗi',
  manual_pending: 'Chờ gửi thủ công',
};
export const ALERT_SEVERITY_LABEL: Record<AlertSeverity, string> = { info: 'Lưu ý', warning: 'Cảnh báo', danger: 'Nguy cơ cao' };
export const REWARD_LABEL: Record<RewardTitle, string> = { xuat_sac: 'Học sinh Xuất sắc', gioi: 'Học sinh Giỏi' };
export const PROMOTION_LABEL: Record<PromotionStatus, string> = {
  len_lop: 'Được lên lớp',
  kiem_tra_lai: 'Kiểm tra lại trong hè',
  ren_luyen_he: 'Rèn luyện trong hè',
  kiem_tra_lai_va_ren_luyen_he: 'Kiểm tra lại và rèn luyện trong hè',
  o_lai_lop: 'Không được lên lớp',
  chua_du_du_lieu: 'Chưa đủ dữ liệu',
};

/** Định dạng điểm kiểu Việt Nam: 7.5 → "7,5" */
export function formatScore(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return v.toFixed(1).replace('.', ',');
}
