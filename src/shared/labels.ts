import type {
  ActivityActor,
  AnnouncementAudience,
  CheckinSource,
  ContactChannel,
  ContactDirection,
  DeskType,
  DeviceKind,
  FundItemKind,
  FundPaymentStatus,
  FundTransactionType,
  JournalKind,
  LeaveSessions,
  LeaveStatus,
  LessonRating,
  PaymentMethod,
  StreamType,
  StudentRole,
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

// ---------- Mở rộng ----------
export const STUDENT_ROLE_LABEL: Record<StudentRole, string> = {
  '': '—',
  lop_truong: 'Lớp trưởng',
  lop_pho_hoc_tap: 'Lớp phó học tập',
  lop_pho_lao_dong: 'Lớp phó lao động',
  lop_pho_van_the: 'Lớp phó văn thể',
  to_truong: 'Tổ trưởng',
  to_pho: 'Tổ phó',
  thu_quy: 'Thủ quỹ',
  sao_do: 'Sao đỏ',
};
export const DESK_TYPE_LABEL: Record<DeskType, string> = { single: 'Bàn đơn', double: 'Bàn đôi' };
export const DEVICE_KIND_LABEL: Record<DeviceKind, string> = { camera: 'Camera', sensor: 'Cảm biến', rfid: 'Đầu đọc thẻ', other: 'Khác' };
export const STREAM_TYPE_LABEL: Record<StreamType, string> = {
  hls: 'HLS (.m3u8)',
  mjpeg: 'MJPEG (ảnh động)',
  iframe: 'Trang nhúng (iframe)',
  webrtc: 'WebRTC',
  rtsp: 'RTSP (chỉ ghi chú, không xem trực tiếp trên web)',
  '': 'Không có luồng',
};
export const CHECKIN_SOURCE_LABEL: Record<CheckinSource, string> = { rfid: 'Thẻ RFID', qr: 'Mã QR', face: 'Nhận diện khuôn mặt', manual: 'GVCN ghi nhận', other: 'Khác' };
export const FUND_ITEM_KIND_LABEL: Record<FundItemKind, string> = {
  quy_lop: 'Quỹ lớp',
  bao_hiem: 'Bảo hiểm',
  dong_phuc: 'Đồng phục',
  hoc_pham: 'Học phẩm, sách vở',
  hoat_dong: 'Hoạt động, trải nghiệm',
  khac: 'Khoản khác',
};
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = { tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản', khac: 'Khác' };
export const FUND_TX_TYPE_LABEL: Record<FundTransactionType, string> = { thu: 'Thu', chi: 'Chi' };
export const FUND_PAYMENT_STATUS_LABEL: Record<FundPaymentStatus, string> = { du: 'Đã nộp đủ', thieu: 'Nộp thiếu', chua: 'Chưa nộp', mien: 'Miễn' };
/** Danh mục thu/chi gợi ý cho sổ quỹ */
export const FUND_CATEGORY_LABEL: Record<string, string> = {
  thu_quy_lop: 'Thu quỹ lớp',
  thu_ho: 'Thu hộ (bảo hiểm, đồng phục...)',
  thu_tai_tro: 'Tài trợ, ủng hộ',
  thu_khac: 'Thu khác',
  chi_hoat_dong: 'Chi hoạt động, sự kiện',
  chi_khen_thuong: 'Chi khen thưởng',
  chi_van_phong_pham: 'Chi văn phòng phẩm, trang trí lớp',
  chi_tham_hoi: 'Chi thăm hỏi',
  chi_nop_truong: 'Nộp về trường (thu hộ)',
  chi_khac: 'Chi khác',
  khac: 'Khác',
};
export const ACTIVITY_ACTOR_LABEL: Record<ActivityActor, string> = { gvcn: 'GVCN', phu_huynh: 'Phụ huynh', thiet_bi: 'Thiết bị', he_thong: 'Hệ thống' };
export const CONTACT_CHANNEL_LABEL: Record<ContactChannel, string> = {
  goi_dien: 'Gọi điện',
  gap_truc_tiep: 'Gặp trực tiếp',
  zalo: 'Zalo',
  hop_phu_huynh: 'Họp phụ huynh',
  thu_giay: 'Thư / giấy mời',
  cong_phu_huynh: 'Cổng phụ huynh',
  khac: 'Khác',
};
export const CONTACT_DIRECTION_LABEL: Record<ContactDirection, string> = { gvcn_den_ph: 'GVCN liên hệ phụ huynh', ph_den_gvcn: 'Phụ huynh liên hệ GVCN' };
export const JOURNAL_KIND_LABEL: Record<JournalKind, string> = {
  tuan: 'Nhật ký tuần',
  sinh_hoat_lop: 'Sinh hoạt lớp',
  hop_phu_huynh: 'Biên bản họp phụ huynh',
  su_kien: 'Sự kiện',
  ghi_chu: 'Ghi chú',
};
export const ANNOUNCEMENT_AUDIENCE_LABEL: Record<AnnouncementAudience, string> = { phu_huynh: 'Phụ huynh', hoc_sinh: 'Học sinh', tat_ca: 'Tất cả' };
export const LEAVE_SESSIONS_LABEL: Record<LeaveSessions, string> = { sang: 'Buổi sáng', chieu: 'Buổi chiều', ca_ngay: 'Cả ngày' };
export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = { cho_duyet: 'Chờ duyệt', da_duyet: 'Đã duyệt', tu_choi: 'Từ chối' };
export const LESSON_RATING_LABEL: Record<LessonRating, string> = { tot: 'Tốt', kha: 'Khá', trung_binh: 'Trung bình', yeu: 'Yếu' };

/** Định dạng tiền VND: 1500000 → "1.500.000 ₫" */
export function formatVND(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return new Intl.NumberFormat('vi-VN').format(v) + ' ₫';
}
