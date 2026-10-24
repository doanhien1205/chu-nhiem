/**
 * Cấu hình Zalo: gộp giá trị lưu trong Cài đặt (DB) với biến môi trường (ZALO_*), và cập nhật từ PUT /zalo/config | PUT /settings.
 */
import { count, isNotNull } from 'drizzle-orm';
import type { z } from 'zod';
import type { AppContext } from '../../context';
import { zaloFollowers } from '../../db/schema';
import { SETTING_KEYS, type ZaloOaSettings } from '../settings';
import type { zaloConfigSchema } from '../../../shared/schemas';
import type { AppSettings, Channel, ZaloStatus } from '../../../shared/types';

export type ZaloConfigInput = z.infer<typeof zaloConfigSchema>;

const CHANNELS: readonly Channel[] = ['mock', 'manual', 'oa', 'zns'];

export function isChannel(v: unknown): v is Channel {
  return typeof v === 'string' && (CHANNELS as readonly string[]).includes(v);
}

/** Cài đặt OA hiệu lực: giá trị trong DB, thiếu thì lấy từ biến môi trường */
export function effectiveOaSettings(ctx: AppContext): ZaloOaSettings {
  const saved = ctx.settings.zaloOa();
  const env = ctx.config.zalo;
  return {
    ...saved,
    appId: saved.appId || env.appId,
    appSecret: saved.appSecret || env.appSecret,
    oaId: saved.oaId || env.oaId,
    accessToken: saved.accessToken || env.accessToken,
    refreshToken: saved.refreshToken || env.refreshToken,
    // token từ env không biết hạn → expiresAt null (dùng tới khi Zalo báo -216/-220)
    expiresAt: saved.accessToken ? saved.expiresAt : null,
  };
}

/** Kênh gửi tin hiệu lực: Cài đặt > ZALO_PROVIDER > manual */
export function effectiveProvider(ctx: AppContext): Channel {
  const saved = ctx.settings.get<string>(SETTING_KEYS.zaloProvider, '');
  if (isChannel(saved)) return saved;
  return isChannel(ctx.config.zalo.provider) ? ctx.config.zalo.provider : 'manual';
}

/** Ghi đè một phần cài đặt OA đã lưu trong DB */
export function saveOaSettings(ctx: AppContext, patch: Partial<ZaloOaSettings>): ZaloOaSettings {
  const next = { ...ctx.settings.zaloOa(), ...patch };
  ctx.settings.set(SETTING_KEYS.zaloOa, next);
  return next;
}

export function oauthRedirectUri(ctx: AppContext): string {
  return `${ctx.config.publicBaseUrl.replace(/\/+$/, '')}/api/zalo/oauth/callback`;
}

export function webhookUrl(ctx: AppContext): string {
  return `${ctx.config.publicBaseUrl.replace(/\/+$/, '')}/api/zalo/webhook`;
}

/**
 * Áp dụng cấu hình Zalo (dùng chung cho PUT /zalo/config và PUT /settings).
 * - Trường `undefined` giữ nguyên; chuỗi rỗng = xoá.
 * - Access token nhập tay: không biết hạn → coi như còn 24 giờ.
 */
export function applyZaloConfig(ctx: AppContext, body: ZaloConfigInput): void {
  if (body.provider) ctx.settings.set(SETTING_KEYS.zaloProvider, body.provider);
  if (body.oa) {
    const cur = ctx.settings.zaloOa();
    const next: ZaloOaSettings = { ...cur };
    for (const k of ['appId', 'appSecret', 'oaId', 'accessToken', 'refreshToken', 'oaSecretKey'] as const) {
      const v = body.oa[k];
      if (v !== undefined) next[k] = v;
    }
    if (body.oa.accessToken !== undefined && body.oa.accessToken !== cur.accessToken) {
      next.expiresAt = body.oa.accessToken ? new Date(ctx.now().getTime() + 24 * 3600 * 1000).toISOString() : null;
    }
    // đổi OA/App → tên OA cũ không còn đúng
    if ((body.oa.oaId !== undefined && body.oa.oaId !== cur.oaId) || (body.oa.appId !== undefined && body.oa.appId !== cur.appId)) {
      next.oaName = null;
    }
    ctx.settings.set(SETTING_KEYS.zaloOa, next);
  }
  if (body.zns) ctx.settings.patch(SETTING_KEYS.zaloZns, { enabled: false }, body.zns);
}

/** Phần `zalo` của GET /settings */
export function zaloSettingsSnapshot(ctx: AppContext): AppSettings['zalo'] {
  const oa = effectiveOaSettings(ctx);
  return {
    provider: effectiveProvider(ctx),
    oa: {
      appId: oa.appId,
      oaId: oa.oaId,
      hasAppSecret: Boolean(oa.appSecret),
      hasOaSecretKey: Boolean(oa.oaSecretKey),
      hasAccessToken: Boolean(oa.accessToken),
      hasRefreshToken: Boolean(oa.refreshToken),
      expiresAt: oa.expiresAt,
      oaName: oa.oaName,
    },
    zns: ctx.settings.zaloZns(),
  };
}

/** GET /zalo/status */
export function zaloStatus(ctx: AppContext): ZaloStatus {
  const oa = effectiveOaSettings(ctx);
  const followers = ctx.db.select({ n: count() }).from(zaloFollowers).get()?.n ?? 0;
  const matched = ctx.db.select({ n: count() }).from(zaloFollowers).where(isNotNull(zaloFollowers.guardianId)).get()?.n ?? 0;
  return {
    provider: effectiveProvider(ctx),
    oa: {
      configured: Boolean(oa.appId && oa.appSecret && oa.oaId),
      appId: oa.appId,
      oaId: oa.oaId,
      hasAccessToken: Boolean(oa.accessToken),
      hasRefreshToken: Boolean(oa.refreshToken),
      expiresAt: oa.expiresAt,
      oaName: oa.oaName,
      hasAppSecret: Boolean(oa.appSecret),
      hasOaSecretKey: Boolean(oa.oaSecretKey),
      webhookUrl: webhookUrl(ctx),
      redirectUri: oauthRedirectUri(ctx),
    },
    zns: { enabled: ctx.settings.zaloZns().enabled },
    followers,
    matchedFollowers: matched,
  };
}
