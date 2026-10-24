/**
 * Các kênh gửi tin: mock (demo), manual (deep link Zalo cá nhân), oa (tin tư vấn OA / ZBS template qua UID), zns (ZBS template qua SĐT).
 */
import type { AppContext } from '../../context';
import { HttpError } from '../../lib/errors';
import { phoneToZaloFormat } from '../../lib/util';
import { zaloDeepLink } from '../templates';
import type { Channel } from '../../../shared/types';
import { ZbsClient } from './client';
import { effectiveProvider } from './config';
import { ZaloApiError, errorMessageVi } from './errors';
import { oaClientFor } from './followers';
import { ensureAccessToken, forceRefreshOrNull } from './tokenStore';
import type { OutgoingMessage, ProviderResult, ZaloProvider } from './types';
import { buildTemplateData, znsTemplateFor } from './znsData';

let mockCounter = 0;

/** Luôn thành công – dùng cho demo/test */
export class MockProvider implements ZaloProvider {
  readonly channel = 'mock' as const;
  async send(_input: OutgoingMessage): Promise<ProviderResult> {
    mockCounter += 1;
    return { status: 'sent', providerMessageId: `mock-${mockCounter}` };
  }
}

/** Gửi thủ công bằng Zalo cá nhân: tạo tin chờ + deep link https://zalo.me/84… */
export class ManualProvider implements ZaloProvider {
  readonly channel = 'manual' as const;
  async send(input: OutgoingMessage): Promise<ProviderResult> {
    const deepLink = zaloDeepLink(input.to.phone) ?? undefined;
    return { status: 'manual_pending', deepLink };
  }
}

function failed(error: string, phone: string, errorCode?: number): ProviderResult {
  const deepLink = zaloDeepLink(phone) ?? undefined;
  return { status: 'failed', error, errorCode, deepLink };
}

function describeFailure(e: unknown): { error: string; errorCode?: number } {
  if (e instanceof ZaloApiError) return { error: e.message, errorCode: e.code };
  if (e instanceof HttpError) return { error: e.message };
  return { error: `Lỗi kết nối Zalo: ${errorMessageVi(e)}` };
}

/**
 * Zalo Official Account: tin tư vấn văn bản (cần phụ huynh đã ghép user_id và tương tác với OA trong 7 ngày).
 * Nếu -230/-232 và mẫu có mã ZNS → thử gửi ZBS template qua UID.
 */
export class OaProvider implements ZaloProvider {
  readonly channel = 'oa' as const;
  constructor(private readonly ctx: AppContext) {}

  async send(input: OutgoingMessage): Promise<ProviderResult> {
    const { to } = input;
    if (!to.zaloUserId) {
      return failed('Phụ huynh chưa được ghép với tài khoản Zalo OA (vào Cài đặt > Zalo > Người quan tâm để ghép, hoặc gửi thủ công)', to.phone);
    }
    const client = oaClientFor(this.ctx);
    try {
      const r = await client.sendCsText(to.zaloUserId, input.body);
      return { status: 'sent', providerMessageId: r.messageId };
    } catch (e) {
      if (e instanceof ZaloApiError && e.isInteractionError) {
        const ref = znsTemplateFor(this.ctx.db, input.templateKey);
        if (ref) {
          try {
            const r = await client.sendTemplateByUid(to.zaloUserId, ref.templateId, buildTemplateData(ref, input.params));
            return { status: 'sent', providerMessageId: r.messageId };
          } catch (e2) {
            const d = describeFailure(e2);
            return failed(`${e.message}; gửi mẫu ZBS qua UID cũng lỗi: ${d.error}`, to.phone, d.errorCode ?? e.code);
          }
        }
      }
      const d = describeFailure(e);
      return failed(d.error, to.phone, d.errorCode);
    }
  }
}

/** ZBS Template Message (ZNS) qua số điện thoại – cần mẫu đã duyệt (znsTemplateId) */
export class ZnsProvider implements ZaloProvider {
  readonly channel = 'zns' as const;
  constructor(private readonly ctx: AppContext) {}

  async send(input: OutgoingMessage): Promise<ProviderResult> {
    const { to } = input;
    const phone84 = phoneToZaloFormat(to.phone);
    if (!phone84) return failed('Số điện thoại phụ huynh không hợp lệ (cần 10 số, bắt đầu bằng 0 hoặc +84)', to.phone);
    const ref = znsTemplateFor(this.ctx.db, input.templateKey);
    if (!ref) {
      return failed(
        input.templateKey
          ? `Mẫu "${input.templateKey}" chưa cấu hình ZNS (cần nhập mã mẫu ZNS đã duyệt trong Tin nhắn > Mẫu tin)`
          : 'Tin tự soạn không gửi được qua ZNS – ZNS chỉ gửi theo mẫu đã được Zalo duyệt; hãy chọn mẫu có mã ZNS',
        to.phone,
      );
    }
    const client = new ZbsClient({
      fetch: this.ctx.fetch,
      getToken: () => ensureAccessToken(this.ctx),
      onTokenRefresh: () => forceRefreshOrNull(this.ctx),
    });
    try {
      const r = await client.sendTemplateByPhone(phone84, ref.templateId, buildTemplateData(ref, input.params), input.trackingId);
      return { status: 'sent', providerMessageId: r.msgId };
    } catch (e) {
      const d = describeFailure(e);
      return failed(d.error, to.phone, d.errorCode);
    }
  }
}

/** Provider theo Cài đặt (zalo.provider) hoặc kênh chỉ định */
export function getProvider(ctx: AppContext, channel?: Channel): ZaloProvider {
  const ch = channel ?? effectiveProvider(ctx);
  switch (ch) {
    case 'mock':
      return new MockProvider();
    case 'oa':
      return new OaProvider(ctx);
    case 'zns':
      return new ZnsProvider(ctx);
    case 'manual':
    default:
      return new ManualProvider();
  }
}
