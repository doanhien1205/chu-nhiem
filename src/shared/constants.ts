import type { CommendationKind, Severity, SubjectKind } from './types';

/**
 * Hằng số nghiệp vụ theo Thông tư 22/2021/TT-BGDĐT và Chương trình GDPT 2018 cấp THCS.
 * (Các con số được đối chiếu với toàn văn thông tư – xem docs/TT22-RULES.md.)
 */

/** Số ĐĐGtx mỗi học kì theo số tiết/năm (TT22 Điều 6 khoản 2) */
export function txCountForScoreSubject(periodsPerYear: number): number {
  if (periodsPerYear <= 35) return 2;
  if (periodsPerYear <= 70) return 3;
  return 4;
}
/** Môn đánh giá bằng nhận xét: mỗi học kì chọn 2 lần ĐĐGtx */
export const TX_COUNT_COMMENT_SUBJECT = 2;

/** Ngưỡng xếp mức kết quả học tập (TT22 Điều 9) */
export const ACADEMIC_RULES = {
  /** Tốt: tất cả môn điểm ≥ 6,5 và ≥ 6 môn ≥ 8,0 */
  tot: { minAll: 6.5, minSixSubjects: 8.0, countSubjects: 6 },
  /** Khá: tất cả môn điểm ≥ 5,0 và ≥ 6 môn ≥ 6,5 */
  kha: { minAll: 5.0, minSixSubjects: 6.5, countSubjects: 6 },
  /** Đạt: ≥ 6 môn ≥ 5,0, không môn nào < 3,5, nhiều nhất 1 môn nhận xét CĐ */
  dat: { minSixSubjects: 5.0, countSubjects: 6, minAny: 3.5, maxCommentCD: 1 },
  /** Điều chỉnh lên mức liền kề khi bị tụt ≥ 2 mức chỉ do 1 môn */
  adjustGapLevels: 2,
} as const;

/** Khen thưởng (TT22 Điều 15): HS Xuất sắc cần ≥ 6 môn ĐTBmcn ≥ 9,0 */
export const REWARD_RULES = { xuatSac: { minSubjects: 6, minAverage: 9.0 } } as const;

/** Lên lớp (TT22 Điều 12): nghỉ không quá 45 buổi/năm */
export const MAX_ABSENCES_PER_YEAR = 45;
/** Kiểm tra lại các môn có ĐTBmcn dưới 5,0 hoặc CĐ */
export const RETEST_THRESHOLD = 5.0;

export interface DefaultSubject {
  code: string;
  name: string;
  shortName: string;
  kind: SubjectKind;
  periodsPerYear: number;
  groupCode?: string;
  /** chỉ áp dụng cho các khối này (mặc định mọi khối 6–9) */
  grades?: number[];
}

/** Bộ môn mặc định cấp THCS theo CT GDPT 2018 (số tiết/năm theo kế hoạch giáo dục chuẩn) */
export const DEFAULT_SUBJECTS_THCS: DefaultSubject[] = [
  { code: 'VAN', name: 'Ngữ văn', shortName: 'Văn', kind: 'score', periodsPerYear: 140 },
  { code: 'TOAN', name: 'Toán', shortName: 'Toán', kind: 'score', periodsPerYear: 140 },
  { code: 'ANH', name: 'Ngoại ngữ 1 (Tiếng Anh)', shortName: 'Anh', kind: 'score', periodsPerYear: 105 },
  { code: 'GDCD', name: 'Giáo dục công dân', shortName: 'GDCD', kind: 'score', periodsPerYear: 35 },
  { code: 'LSDL', name: 'Lịch sử và Địa lí', shortName: 'LS&ĐL', kind: 'score', periodsPerYear: 105 },
  { code: 'KHTN', name: 'Khoa học tự nhiên', shortName: 'KHTN', kind: 'score', periodsPerYear: 140 },
  { code: 'CN', name: 'Công nghệ', shortName: 'CN', kind: 'score', periodsPerYear: 35, grades: [6, 7] },
  // Công nghệ lớp 8, 9 có 52 tiết/năm (CT GDPT 2018) → 3 ĐĐGtx/học kì
  { code: 'CN', name: 'Công nghệ', shortName: 'CN', kind: 'score', periodsPerYear: 52, grades: [8, 9] },
  { code: 'TIN', name: 'Tin học', shortName: 'Tin', kind: 'score', periodsPerYear: 35 },
  { code: 'GDTC', name: 'Giáo dục thể chất', shortName: 'GDTC', kind: 'comment', periodsPerYear: 70 },
  // Nghệ thuật là MỘT môn nhận xét gồm 2 nội dung Âm nhạc, Mĩ thuật (CV 3699/BGDĐT-GDTrH):
  // mỗi học kì 2 ĐGtx (1 Âm nhạc + 1 Mĩ thuật), 1 GK, 1 CK; GK/CK Đ khi cả hai nội dung Đ.
  { code: 'NT', name: 'Nghệ thuật (Âm nhạc, Mĩ thuật)', shortName: 'NT', kind: 'comment', periodsPerYear: 70 },
  { code: 'HDTN', name: 'Hoạt động trải nghiệm, hướng nghiệp', shortName: 'HĐTN', kind: 'comment', periodsPerYear: 105 },
  { code: 'GDDP', name: 'Nội dung giáo dục của địa phương', shortName: 'GDĐP', kind: 'comment', periodsPerYear: 35 },
];

/** Tên nhóm môn (dùng khi trường tách Âm nhạc 'AN' + Mĩ thuật 'MT' thành 2 dòng, gộp lại thành Nghệ thuật khi xét) */
export const SUBJECT_GROUP_NAMES: Record<string, string> = { NT: 'Nghệ thuật' };

/** Lấy bộ môn mặc định cho một khối lớp */
export function defaultSubjectsForGrade(grade: number): DefaultSubject[] {
  return DEFAULT_SUBJECTS_THCS.filter((s) => !s.grades || s.grades.includes(grade));
}

/** Nhãn gợi ý cho các cột ĐĐGtx của một môn (vd Nghệ thuật: Âm nhạc / Mĩ thuật) */
export const TX_LABEL_HINTS: Record<string, string[]> = { NT: ['Âm nhạc', 'Mĩ thuật'] };

/** Môn tự chọn có thể thêm */
export const OPTIONAL_SUBJECTS_THCS: DefaultSubject[] = [
  { code: 'NN2', name: 'Ngoại ngữ 2', shortName: 'NN2', kind: 'score', periodsPerYear: 105 },
  { code: 'TDT', name: 'Tiếng dân tộc thiểu số', shortName: 'TDT', kind: 'score', periodsPerYear: 105 },
];

export interface DefaultViolationType {
  code: string;
  name: string;
  points: number;
  severity: Severity;
}

/**
 * Danh mục lỗi mẫu theo thực tiễn nội quy trường THCS (KHÔNG phải quy định của Bộ; mỗi trường tự quy định).
 * Điểm = điểm trừ thi đua.
 */
export const DEFAULT_VIOLATION_TYPES: DefaultViolationType[] = [
  { code: 'DI_MUON', name: 'Đi học muộn', points: 2, severity: 'nhe' },
  { code: 'KHONG_BAI_TAP', name: 'Không làm bài tập về nhà', points: 2, severity: 'nhe' },
  { code: 'KHONG_HOC_BAI', name: 'Không học bài cũ', points: 2, severity: 'nhe' },
  { code: 'THIEU_SACH_VO', name: 'Không mang đủ sách vở, dụng cụ học tập', points: 1, severity: 'nhe' },
  { code: 'DONG_PHUC', name: 'Không mặc đồng phục / sai trang phục', points: 2, severity: 'nhe' },
  { code: 'MAT_TRAT_TU', name: 'Nói chuyện riêng, mất trật tự trong giờ học', points: 2, severity: 'nhe' },
  { code: 'TRUC_NHAT', name: 'Không trực nhật, vệ sinh lớp', points: 2, severity: 'nhe' },
  { code: 'AN_QUA', name: 'Ăn quà vặt trong lớp', points: 1, severity: 'nhe' },
  { code: 'KHAN_QUANG', name: 'Không đeo khăn quàng / thẻ học sinh', points: 1, severity: 'nhe' },
  { code: 'DIEN_THOAI', name: 'Sử dụng điện thoại trong giờ học không được phép', points: 5, severity: 'vua' },
  { code: 'NOI_TUC', name: 'Nói tục, chửi bậy', points: 3, severity: 'vua' },
  { code: 'GIAO_THONG', name: 'Vi phạm an toàn giao thông', points: 5, severity: 'vua' },
  { code: 'BO_TIET', name: 'Bỏ tiết, trốn học', points: 10, severity: 'nang' },
  { code: 'VO_LE', name: 'Vô lễ với giáo viên, nhân viên nhà trường', points: 10, severity: 'nang' },
  { code: 'GIAN_LAN', name: 'Gian lận trong kiểm tra, đánh giá', points: 10, severity: 'nang' },
  { code: 'DANH_NHAU', name: 'Gây gổ, đánh nhau', points: 15, severity: 'nang' },
  { code: 'THUOC_LA', name: 'Hút thuốc lá, thuốc lá điện tử', points: 15, severity: 'nang' },
  { code: 'PHA_HOAI', name: 'Phá hoại tài sản nhà trường', points: 10, severity: 'nang' },
  { code: 'KHAC', name: 'Vi phạm khác', points: 0, severity: 'nhe' },
];

/** Điểm cộng thi đua mặc định theo hình thức khen thưởng */
export const DEFAULT_COMMENDATION_POINTS: Record<CommendationKind, number> = {
  tuyen_duong_lop: 2,
  tuyen_duong_truong: 5,
  giay_khen: 10,
  thu_khen: 5,
  khac: 1,
};

/** Các placeholder dùng trong mẫu tin nhắn ({{ten}}) */
export const TEMPLATE_PLACEHOLDERS: Array<{ key: string; label: string }> = [
  { key: 'ten_hs', label: 'Họ tên học sinh' },
  { key: 'ten_ph', label: 'Tên phụ huynh' },
  { key: 'lop', label: 'Tên lớp' },
  { key: 'truong', label: 'Tên trường' },
  { key: 'nam_hoc', label: 'Năm học' },
  { key: 'hoc_ki', label: 'Học kì (I/II)' },
  { key: 'gvcn', label: 'Tên GVCN' },
  { key: 'sdt_gvcn', label: 'SĐT GVCN' },
  { key: 'ngay', label: 'Ngày (dd/mm/yyyy)' },
  { key: 'mon', label: 'Tên môn học' },
  { key: 'loai_diem', label: 'Loại điểm (ĐĐGtx/ĐĐGgk/ĐĐGck/ĐTBmhk)' },
  { key: 'diem', label: 'Điểm' },
  { key: 'noi_dung', label: 'Nội dung (vi phạm / thông báo)' },
  { key: 'bien_phap', label: 'Biện pháp kỷ luật' },
  { key: 'so_buoi_nghi', label: 'Số buổi nghỉ' },
  { key: 'ket_qua_hoc_tap', label: 'Mức kết quả học tập' },
  { key: 'ket_qua_ren_luyen', label: 'Mức kết quả rèn luyện' },
  { key: 'bang_diem', label: 'Bảng điểm tóm tắt (nhiều dòng)' },
  { key: 'nhan_xet', label: 'Nhận xét của GVCN' },
];

export interface DefaultTemplate {
  key: string;
  name: string;
  body: string;
}

export const DEFAULT_MESSAGE_TEMPLATES: DefaultTemplate[] = [
  {
    key: 'diem_thap',
    name: 'Cảnh báo điểm thấp',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n' +
      'GVCN xin thông báo: em {{ten_hs}} có điểm {{loai_diem}} môn {{mon}} là {{diem}} (dưới 5,0).\n' +
      'Kính mong gia đình quan tâm, nhắc nhở em ôn tập và phối hợp cùng giáo viên.\n' +
      'Trân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'vi_pham',
    name: 'Thông báo vi phạm nội quy',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n' +
      'Ngày {{ngay}}, em {{ten_hs}} vi phạm nội quy: {{noi_dung}}.\n' +
      'Biện pháp giáo dục: {{bien_phap}}.\n' +
      'Kính mong gia đình phối hợp nhắc nhở, giúp em tiến bộ. Trân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'nghi_hoc',
    name: 'Thông báo nghỉ học',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n' +
      'Hôm nay {{ngay}}, em {{ten_hs}} vắng mặt tại lớp ({{noi_dung}}). Tính đến nay em đã nghỉ {{so_buoi_nghi}} buổi.\n' +
      'Kính mong gia đình phản hồi lý do để nhà trường nắm được. Trân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'chuyen_can_canh_bao',
    name: 'Cảnh báo chuyên cần',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n' +
      'Em {{ten_hs}} đã nghỉ học {{so_buoi_nghi}} buổi trong năm học {{nam_hoc}}. Theo Thông tư 22/2021/TT-BGDĐT, học sinh nghỉ quá 45 buổi/năm sẽ không được lên lớp.\n' +
      'Kính mong gia đình quan tâm, bảo đảm việc đi học chuyên cần của em. Trân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'phieu_lien_lac',
    name: 'Phiếu liên lạc cuối kì',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}, năm học {{nam_hoc}}.\n' +
      'KẾT QUẢ {{hoc_ki}}:\n{{bang_diem}}\n' +
      'Kết quả học tập: {{ket_qua_hoc_tap}}. Kết quả rèn luyện: {{ket_qua_ren_luyen}}. Nghỉ học: {{so_buoi_nghi}} buổi.\n' +
      'Nhận xét: {{nhan_xet}}\n' +
      'Trân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'khen_thuong',
    name: 'Thông báo khen thưởng',
    body:
      'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n' +
      'GVCN vui mừng thông báo: em {{ten_hs}} được khen thưởng: {{noi_dung}}.\n' +
      'Chúc mừng gia đình và mong em tiếp tục phát huy! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
  {
    key: 'thong_bao_chung',
    name: 'Thông báo chung',
    body: 'Kính gửi {{ten_ph}} – PHHS em {{ten_hs}}, lớp {{lop}}.\n{{noi_dung}}\nTrân trọng! GVCN {{gvcn}} – {{sdt_gvcn}}',
  },
];
