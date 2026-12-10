/**
 * Client gọi Zalo OA OpenAPI v3.0 và ZBS (ZNS qua SĐT) – docs/research/zalo-api.md mục 1.3–1.8, 2.2–2.3, 2.9.
 * Mọi phản hồi Zalo dạng { error, message, data }; error ≠ 0 → ZaloApiError.
 * Lỗi token (-216/-220 OA, -124 ZNS) → gọi onTokenRefresh một lần rồi gọi lại.
 */
import { normalizePhoneVN } from '../../lib/util';
import { ZaloApiError, type ZaloApiKind } from './errors';
import type { FetchLike } from './types';

export const OA_API_BASE = 'https://openapi.zalo.me';
export const ZBS_API_BASE = 'https://business.openapi.zalo.me';

export interface ZaloClientOptions {
  fetch: FetchLike;
  /** Lấy access token hiện tại (tự làm mới nếu đã hết hạn theo expiresAt) */
  getToken: () => Promise<string>;
  /** Token bị Zalo từ chối → làm mới bắt buộc; trả token mới hoặc null nếu không làm mới được */
  onTokenRefresh?: () => Promise<string | null>;
}

interface ZaloEnvelope<T> {
  error?: number | string;
  message?: string;
  data?: T;
  /** API gửi ZBS template qua UID đặt sent_time ngoài data */
  sent_time?: string;
}

type Query = Record<string, string>;

interface RequestArgs {
  method: 'GET' | 'POST';
  url: string;
  query?: Query;
  body?: unknown;
}

function stringOf(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

abstract class ZaloBaseClient {
  protected abstract readonly kind: ZaloApiKind;

  constructor(protected readonly opts: ZaloClientOptions) {}

  protected async call<T>(args: RequestArgs): Promise<T> {
    let token = await this.opts.getToken();
    let env = await this.raw<T>(args, token);
    const code = Number(env.error ?? 0);
    if (code !== 0 && this.isTokenError(code) && this.opts.onTokenRefresh) {
      const fresh = await this.opts.onTokenRefresh();
      if (fresh) {
        token = fresh;
        env = await this.raw<T>(args, token);
      }
    }
    const finalCode = Number(env.error ?? 0);
    if (finalCode !== 0) throw new ZaloApiError(finalCode, stringOf(env.message), this.kind);
    return (env.data ?? ({} as T)) as T;
  }

  private isTokenError(code: number): boolean {
    return this.kind === 'zns' ? code === -124 : code === -216 || code === -220;
  }

  private async raw<T>(args: RequestArgs, token: string): Promise<ZaloEnvelope<T>> {
    const url = args.query ? `${args.url}?${new URLSearchParams(args.query).toString()}` : args.url;
    const headers: Record<string, string> = { access_token: token };
    const init: RequestInit = { method: args.method, headers };
    if (args.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(args.body);
    }
    let res: Response;
    try {
      res = await this.opts.fetch(url, init);
    } catch (e) {
      throw new ZaloApiError(-1, `không kết nối được tới Zalo (${e instanceof Error ? e.message : String(e)})`, this.kind);
    }
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch {
      throw new ZaloApiError(-1, `phản hồi không hợp lệ từ Zalo (HTTP ${res.status})`, this.kind);
    }
    if (!parsed || typeof parsed !== 'object') throw new ZaloApiError(-1, `phản hồi không hợp lệ từ Zalo (HTTP ${res.status})`, this.kind);
    const env = parsed as ZaloEnvelope<T>;
    if (env.error === undefined && !res.ok) throw new ZaloApiError(-res.status, `HTTP ${res.status}`, this.kind);
    return env;
  }
}

// ---------- OA OpenAPI v3.0 ----------

export interface OaSendResult {
  messageId: string;
  userId: string;
  sentTime: string;
  quota?: Record<string, unknown>;
}

export interface OaFollowerPage {
  total: number;
  count: number;
  offset: number;
  users: string[];
}

export interface OaUserDetail {
  userId: string;
  displayName: string;
  avatar: string;
  isFollower: boolean;
  /** SĐT phụ huynh đã chia sẻ với OA, chuẩn hoá 0xxxxxxxxx ('' nếu chưa chia sẻ) */
  phone: string;
  sharedName: string;
  lastInteractionDate: string;
  isSensitive: boolean;
}

export interface OaInfo {
  oaId: string;
  name: string;
  description: string;
  isVerified: boolean;
}

export class ZaloOaClient extends ZaloBaseClient {
  protected readonly kind = 'oa' as const;

  /** Tin tư vấn dạng văn bản (cần phụ huynh tương tác với OA trong 7 ngày) */
  async sendCsText(userId: string, text: string): Promise<OaSendResult> {
    const data = await this.call<Record<string, unknown>>({
      method: 'POST',
      url: `${OA_API_BASE}/v3.0/oa/message/cs`,
      body: { recipient: { user_id: userId }, message: { text } },
    });
    return toSendResult(data, userId);
  }

  /** ZBS Template Message qua UID (thay tin Giao dịch cũ) */
  async sendTemplateByUid(userId: string, templateId: string, templateData: Record<string, string>): Promise<OaSendResult> {
    const data = await this.call<Record<string, unknown>>({
      method: 'POST',
      url: `${OA_API_BASE}/v3.0/oa/message/template`,
      body: { user_id: userId, template_id: templateId, template_data: templateData },
    });
    return toSendResult(data, userId);
  }

  /** Danh sách người quan tâm (chỉ có user_id); count ≤ 50 */
  async listFollowers(offset = 0, count = 50): Promise<OaFollowerPage> {
    const data = await this.call<{ total?: number; count?: number; offset?: number; users?: Array<{ user_id?: unknown }> }>({
      method: 'GET',
      url: `${OA_API_BASE}/v3.0/oa/user/getlist`,
      query: { data: JSON.stringify({ offset, count: Math.min(50, Math.max(1, count)), is_follower: true }) },
    });
    return {
      total: Number(data.total ?? 0),
      count: Number(data.count ?? 0),
      offset: Number(data.offset ?? offset),
      users: (data.users ?? []).map((u) => stringOf(u.user_id)).filter(Boolean),
    };
  }

  async userDetail(userId: string): Promise<OaUserDetail> {
    const d = await this.call<Record<string, unknown>>({
      method: 'GET',
      url: `${OA_API_BASE}/v3.0/oa/user/detail`,
      query: { data: JSON.stringify({ user_id: userId }) },
    });
    const shared = (d.shared_info && typeof d.shared_info === 'object' ? d.shared_info : {}) as Record<string, unknown>;
    const avatars = (d.avatars && typeof d.avatars === 'object' ? d.avatars : {}) as Record<string, unknown>;
    return {
      userId: stringOf(d.user_id) || userId,
      displayName: stringOf(d.display_name),
      avatar: stringOf(d.avatar) || stringOf(avatars['120']) || stringOf(avatars['240']),
      isFollower: Boolean(d.user_is_follower),
      phone: normalizePhoneVN(stringOf(shared.phone)),
      sharedName: stringOf(shared.name),
      lastInteractionDate: stringOf(d.user_last_interaction_date),
      isSensitive: Boolean(d.is_sensitive),
    };
  }

  /** Hạn mức gửi tin tới một user (last_interaction, cs_reply, promotion) */
  quota(userId: string): Promise<Record<string, unknown>> {
    return this.call<Record<string, unknown>>({ method: 'POST', url: `${OA_API_BASE}/v3.0/oa/quota/message`, body: { user_id: userId } });
  }

  /** Thông tin OA (tên) – trả null nếu lỗi */
  async oaInfo(): Promise<OaInfo | null> {
    try {
      const d = await this.call<Record<string, unknown>>({ method: 'GET', url: `${OA_API_BASE}/v2.0/oa/getoa` });
      return {
        oaId: stringOf(d.oa_id),
        name: stringOf(d.name),
        description: stringOf(d.description),
        isVerified: Boolean(d.is_verified),
      };
    } catch {
      return null;
    }
  }
}

function toSendResult(data: Record<string, unknown>, userId: string): OaSendResult {
  return {
    messageId: stringOf(data.message_id),
    userId: stringOf(data.user_id) || userId,
    sentTime: stringOf(data.sent_time),
    quota: data.quota && typeof data.quota === 'object' ? (data.quota as Record<string, unknown>) : undefined,
  };
}

// ---------- ZBS (ZNS qua SĐT) ----------

export interface ZnsSendResult {
  msgId: string;
  sentTime: string;
  quota?: Record<string, unknown>;
}

export interface ZnsTemplateSummary {
  templateId: string;
  templateName: string;
  status: string;
  createdTime: string;
  templateQuality: string;
}

export interface ZnsTemplateParam {
  name: string;
  require: boolean;
  type: string;
  maxLength: number | null;
  minLength: number | null;
  acceptNull: boolean;
}

export interface ZnsTemplateDetail extends ZnsTemplateSummary {
  listParams: ZnsTemplateParam[];
  templateTag: string;
  previewUrl: string;
  priceSdt: string;
  priceUid: string;
  timeout: number | null;
  reason: string;
}

export class ZbsClient extends ZaloBaseClient {
  protected readonly kind = 'zns' as const;

  /** Gửi ZBS Template (ZNS) tới số điện thoại dạng 84xxxxxxxxx */
  async sendTemplateByPhone(
    phone84: string,
    templateId: string,
    templateData: Record<string, string>,
    trackingId: string,
  ): Promise<ZnsSendResult> {
    const d = await this.call<Record<string, unknown>>({
      method: 'POST',
      url: `${ZBS_API_BASE}/message/template`,
      body: { phone: phone84, template_id: templateId, template_data: templateData, tracking_id: trackingId },
    });
    return {
      msgId: stringOf(d.msg_id),
      sentTime: stringOf(d.sent_time),
      quota: d.quota && typeof d.quota === 'object' ? (d.quota as Record<string, unknown>) : undefined,
    };
  }

  /** Mẫu đang hoạt động (status=1 Enable), tối đa 100 */
  async listTemplates(): Promise<ZnsTemplateSummary[]> {
    const d = await this.call<unknown>({
      method: 'GET',
      url: `${ZBS_API_BASE}/template/all`,
      query: { offset: '0', limit: '100', status: '1' },
    });
    const arr = Array.isArray(d) ? d : [];
    return arr.map((t) => toTemplateSummary((t ?? {}) as Record<string, unknown>));
  }

  async templateInfo(templateId: string): Promise<ZnsTemplateDetail> {
    const d = await this.call<Record<string, unknown>>({
      method: 'GET',
      url: `${ZBS_API_BASE}/template/info/v2`,
      query: { template_id: templateId },
    });
    const params = Array.isArray(d.listParams) ? d.listParams : [];
    return {
      ...toTemplateSummary(d),
      templateId: stringOf(d.templateId) || templateId,
      listParams: params.map((p) => {
        const r = (p ?? {}) as Record<string, unknown>;
        return {
          name: stringOf(r.name),
          require: Boolean(r.require),
          type: stringOf(r.type),
          maxLength: r.maxLength === undefined || r.maxLength === null ? null : Number(r.maxLength),
          minLength: r.minLength === undefined || r.minLength === null ? null : Number(r.minLength),
          acceptNull: Boolean(r.acceptNull),
        };
      }),
      templateTag: stringOf(d.templateTag),
      previewUrl: stringOf(d.previewUrl),
      priceSdt: stringOf(d.price_sdt),
      priceUid: stringOf(d.price_uid),
      timeout: d.timeout === undefined || d.timeout === null ? null : Number(d.timeout),
      reason: stringOf(d.reason),
    };
  }

  /** Hạn mức gửi tin ZNS trong ngày/tháng */
  quota(): Promise<Record<string, unknown>> {
    return this.call<Record<string, unknown>>({ method: 'GET', url: `${ZBS_API_BASE}/message/quota` });
  }
}

function toTemplateSummary(t: Record<string, unknown>): ZnsTemplateSummary {
  return {
    templateId: stringOf(t.templateId),
    templateName: stringOf(t.templateName),
    status: stringOf(t.status),
    createdTime: stringOf(t.createdTime),
    templateQuality: stringOf(t.templateQuality),
  };
}
