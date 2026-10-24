/**
 * Kiểu phản hồi phía client cho những endpoint mà `shared/types.ts` chưa định nghĩa DTO riêng.
 * Giữ tối thiểu và bám sát DESIGN.md mục 4; khi server bổ sung kiểu vào shared thì thay thế tại đây.
 */
import type { AlertThresholds, Channel, GuardianRelation, SendResult, ThiDuaConfig } from '../../shared/types';

/** GET /settings */
export interface AppSettings {
  alertThresholds: AlertThresholds;
  thiDua: ThiDuaConfig;
  zalo: {
    provider: Channel;
    oa: { appId: string; oaId: string; hasAppSecret: boolean; hasAccessToken: boolean; hasRefreshToken: boolean; expiresAt: string | null };
    zns: { enabled: boolean };
  };
  security: { hasPassword: boolean };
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

/** Kết quả thao tác không có dữ liệu trả về (xoá, đánh dấu…) */
export interface OkResult {
  ok: true;
}

/** Bộ lọc danh sách vi phạm */
export interface ViolationFilters {
  from?: string;
  to?: string;
  studentId?: number;
  severity?: 'nhe' | 'vua' | 'nang';
}

/** Bộ lọc lịch sử tin nhắn */
export interface MessageFilters {
  status?: 'pending' | 'sent' | 'failed' | 'manual_pending';
  studentId?: number;
}

/** Bộ lọc danh sách học sinh */
export interface StudentFilters {
  status?: 'active' | 'transferred_out' | 'dropped' | 'all';
}
