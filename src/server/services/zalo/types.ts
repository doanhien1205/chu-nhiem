import type { Channel } from '../../../shared/types';

/** Tin cần gửi tới một phụ huynh (đã kết xuất nội dung) */
export interface OutgoingMessage {
  to: { name: string; phone: string; zaloUserId: string | null };
  /** Nội dung đã render (dùng cho tin văn bản / sao chép thủ công) */
  body: string;
  /** Khoá mẫu trong bảng message_templates (để tra mã mẫu ZNS) */
  templateKey: string | null;
  /** Context đã dựng cho mẫu (placeholder → giá trị) – dùng cho template_data của ZNS */
  params: Record<string, string>;
  /** Mã theo dõi do ứng dụng sinh (≤ 48 ký tự, không ký tự đặc biệt) */
  trackingId: string;
}

export interface ProviderResult {
  status: 'sent' | 'failed' | 'manual_pending';
  providerMessageId?: string;
  /** Thông điệp lỗi tiếng Việt dễ hiểu */
  error?: string;
  /** Mã lỗi Zalo (nếu có) */
  errorCode?: number;
  /** Link mở Zalo để gửi thủ công (https://zalo.me/84…) */
  deepLink?: string;
}

export interface ZaloProvider {
  readonly channel: Channel;
  send(input: OutgoingMessage): Promise<ProviderResult>;
}

/** fetch tối giản (ctx.fetch) – giả lập được trong test */
export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;
