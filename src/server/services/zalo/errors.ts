/**
 * Lỗi trả về từ Zalo API (OA OpenAPI v3.0, ZBS/ZNS, OAuth v4) kèm thông điệp tiếng Việt.
 * Bảng mã lấy theo docs/research/zalo-api.md mục 1.10 (OA) và 2.6 (ZBS/ZNS).
 */
export type ZaloApiKind = 'oa' | 'zns' | 'oauth';

/** Mã lỗi OA OpenAPI → giải thích tiếng Việt */
export const OA_ERROR_MESSAGES: Record<number, string> = {
  [-32]: 'Vượt quá giới hạn số lần gọi API trong một phút – hãy thử lại sau ít phút',
  [-200]: 'Gửi tin nhắn thất bại',
  [-201]: 'Tham số gửi lên không hợp lệ',
  [-204]: 'Official Account đã bị vô hiệu hoá',
  [-205]: 'Official Account không tồn tại',
  [-209]: 'Ứng dụng Zalo chưa được kích hoạt API này',
  [-210]: 'Tham số vượt quá giới hạn cho phép',
  [-211]: 'Đã vượt quá hạn mức của tính năng',
  [-212]: 'Ứng dụng chưa đăng ký sử dụng API này (Zalo for Developers > Quản lý ứng dụng > Đăng ký sử dụng API)',
  [-213]: 'Phụ huynh chưa quan tâm (follow) Zalo OA',
  [-216]: 'Access token không hợp lệ',
  [-217]: 'Người dùng đã chặn lời mời từ OA',
  [-218]: 'Đã quá giới hạn số tin gửi đến người dùng này',
  [-219]: 'Ứng dụng Zalo đã bị gỡ hoặc vô hiệu hoá',
  [-220]: 'Access token đã hết hạn hoặc bị thu hồi',
  [-221]: 'Official Account chưa được xác thực',
  [-223]: 'Official Account chưa cấp quyền cho ứng dụng dùng API này',
  [-224]: 'Official Account chưa mua gói dịch vụ (cần gói Tăng trưởng hoặc Toàn diện)',
  [-227]: 'Tài khoản Zalo của người nhận bị khoá hoặc không hoạt động quá 45 ngày',
  [-230]: 'Phụ huynh chưa tương tác với OA trong 7 ngày qua – tin tư vấn chỉ gửi được khi phụ huynh vừa nhắn tin cho OA',
  [-232]: 'Phụ huynh chưa tương tác với OA hoặc lượt tương tác đã hết hạn',
  [-233]: 'Loại tin nhắn không hợp lệ hoặc không được hỗ trợ',
  [-234]: 'Không được gửi loại tin này vào ban đêm (22h–7h)',
  [-235]: 'API này không hỗ trợ loại Official Account của bạn',
  [-240]: 'API tin nhắn v2 đã ngừng hoạt động – cần dùng v3',
  [-242]: 'appsecret_proof không hợp lệ',
  [-244]: 'Phụ huynh đã chặn loại tin này từ OA',
  [-248]: 'Nội dung vi phạm tiêu chuẩn nền tảng Zalo',
  [-249]: 'Mẫu tin không hỗ trợ gửi qua UID (mẫu tạo trước 10/12/2025 hoặc loại OTP/Journey)',
  [-320]: 'Ứng dụng chưa kết nối ZBS Account để dùng tính năng trả phí',
  [-321]: 'ZBS Account của ứng dụng hết tiền hoặc không thanh toán được',
};

/** Mã lỗi ZBS/ZNS (gửi qua SĐT) → giải thích tiếng Việt */
export const ZNS_ERROR_MESSAGES: Record<number, string> = {
  [-100]: 'Lỗi không xác định từ Zalo',
  [-101]: 'Ứng dụng Zalo không hợp lệ',
  [-103]: 'Ứng dụng Zalo chưa được kích hoạt',
  [-104]: 'Secret key của ứng dụng không đúng',
  [-107]: 'ID thông báo không hợp lệ',
  [-108]: 'Số điện thoại không hợp lệ (cần dạng 84xxxxxxxxx)',
  [-109]: 'Mã mẫu ZNS (template_id) không hợp lệ',
  [-110]: 'Phiên bản Zalo của người nhận không hỗ trợ',
  [-111]: 'Mẫu ZNS không có dữ liệu',
  [-113]: 'Nút bấm trong mẫu không hợp lệ',
  [-115]: 'ZBS Account không đủ số dư',
  [-116]: 'Nội dung tham số không hợp lệ',
  [-117]: 'OA hoặc ứng dụng chưa được cấp quyền dùng mẫu này',
  [-118]: 'Số điện thoại không có tài khoản Zalo hoặc đã bị vô hiệu hoá',
  [-120]: 'Official Account chưa mua gói dịch vụ',
  [-121]: 'Nội dung yêu cầu không hợp lệ',
  [-122]: 'Nội dung yêu cầu không hợp lệ',
  [-124]: 'Access token không hợp lệ',
  [-125]: 'OA ID không hợp lệ',
  [-126]: 'Ví development hết tiền',
  [-127]: 'Mẫu thử nghiệm chỉ gửi được cho quản trị viên',
  [-130]: 'Nội dung vượt quá số ký tự cho phép',
  [-131]: 'Mẫu ZNS chưa được phê duyệt',
  [-132]: 'Tham số mẫu không hợp lệ',
  [-133]: 'Không được gửi loại tin này từ 22h đến 7h sáng',
  [-135]: 'OA chưa có quyền gửi tin qua số điện thoại (chưa xác thực hoặc đang dùng gói miễn phí)',
  [-136]: 'Cần kết nối ZBS Account cho ứng dụng',
  [-137]: 'Thanh toán ZBS thất bại',
  [-138]: 'Ứng dụng chưa có quyền gửi tin qua số điện thoại',
  [-139]: 'Người dùng từ chối nhận loại tin này',
  [-140]: 'Người dùng không đủ điều kiện nhận loại tin này theo chính sách Zalo',
  [-141]: 'Người dùng đã từ chối nhận tin qua số điện thoại từ OA',
  [-142]: 'RSA key không hợp lệ',
  [-143]: 'RSA key không hợp lệ',
  [-144]: 'OA đã vượt hạn mức gửi tin trong ngày',
  [-1441]: 'Đã vượt hạn mức tin khuyến mãi trong tháng',
  [-145]: 'OA không được phép gửi loại nội dung này',
  [-147]: 'Mẫu tin đã vượt giới hạn gửi trong ngày',
  [-1471]: 'Người dùng đã nhận đủ số tin hậu mãi cho phép',
  [-1472]: 'Người dùng đã nhận đủ số tin khuyến mãi cho phép',
  [-153]: 'Dữ liệu gửi lên không đúng quy định của mẫu',
  [-160]: 'Vượt hạn mức tạo/sửa mẫu',
  [-161]: 'sending_mode không hợp lệ',
  [-162]: 'sending_mode 3 không hỗ trợ loại mẫu này',
  [-1121]: 'Dữ liệu tham số vượt quá độ dài tối đa',
  [-1122]: 'Thiếu tham số bắt buộc của mẫu',
  [-1123]: 'Không tạo được mã QR',
  [-1124]: 'Tham số có định dạng không hợp lệ',
};

/** Mã lỗi token OA cần làm mới (thử refresh 1 lần rồi gọi lại) */
export const OA_TOKEN_ERROR_CODES = new Set([-216, -220]);
/** Mã lỗi token ZBS/ZNS */
export const ZNS_TOKEN_ERROR_CODES = new Set([-124]);

export function describeZaloError(kind: ZaloApiKind, code: number, rawMessage: string): string {
  const table = kind === 'zns' ? ZNS_ERROR_MESSAGES : OA_ERROR_MESSAGES;
  const known = table[code];
  const raw = rawMessage ? ` – ${rawMessage}` : '';
  if (known) return `${known} (Zalo ${code}${raw})`;
  if (kind === 'oauth') return `Lỗi cấp quyền Zalo (${code}${raw})`;
  return `Zalo trả về lỗi ${code}${raw}`;
}

export class ZaloApiError extends Error {
  constructor(
    public readonly code: number,
    /** Thông báo gốc của Zalo */
    public readonly rawMessage: string,
    public readonly kind: ZaloApiKind = 'oa',
  ) {
    super(describeZaloError(kind, code, rawMessage));
    this.name = 'ZaloApiError';
  }

  /** Token hỏng/hết hạn → nên làm mới rồi thử lại */
  get isTokenError(): boolean {
    return this.kind === 'zns' ? ZNS_TOKEN_ERROR_CODES.has(this.code) : OA_TOKEN_ERROR_CODES.has(this.code);
  }

  /** Lỗi điều kiện gửi tin tư vấn: người dùng chưa tương tác (có thể chuyển sang mẫu ZBS qua UID) */
  get isInteractionError(): boolean {
    return this.kind === 'oa' && (this.code === -230 || this.code === -232);
  }

  get isRateLimit(): boolean {
    return this.code === -32;
  }
}

/** Thông điệp lỗi tiếng Việt cho mọi loại lỗi (ZaloApiError, HttpError, lỗi mạng) */
export function errorMessageVi(e: unknown): string {
  if (e instanceof ZaloApiError) return e.message;
  if (e instanceof Error) return e.message || 'Lỗi không xác định';
  return String(e);
}
