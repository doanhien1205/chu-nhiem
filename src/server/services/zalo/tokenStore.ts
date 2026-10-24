/**
 * Quản lý access token OA: dùng token còn hạn, hết hạn thì làm mới bằng refresh token (single-flight),
 * luôn lưu cặp token MỚI ngay (refresh token chỉ dùng được 1 lần). KHÔNG ghi log token.
 */
import type { AppContext } from '../../context';
import { HttpError } from '../../lib/errors';
import { effectiveOaSettings, saveOaSettings } from './config';
import { ZaloApiError } from './errors';
import { refreshToken as oauthRefresh } from './oauth';

/** Làm mới trước khi hết hạn 10 phút */
const EXPIRY_MARGIN_MS = 10 * 60 * 1000;
/** expiresAt = now + expires_in − 600 s */
const EXPIRY_SAFETY_S = 600;

/** Promise làm mới đang chạy, theo ctx rồi theo appId+oaId */
const inflight = new WeakMap<AppContext, Map<string, Promise<string>>>();

export const notConnectedError = () =>
  new HttpError(
    400,
    'zalo_not_connected',
    'Chưa kết nối Zalo OA. Vào Cài đặt > Zalo, nhập App ID / App Secret / OA ID rồi bấm "Kết nối OA" để cấp quyền (hoặc dán access token lấy từ Zalo API Explorer).',
  );

export function tokenIsFresh(expiresAt: string | null, now: Date): boolean {
  if (!expiresAt) return true; // không biết hạn (token từ env / nhập tay không có hạn) → dùng tới khi Zalo từ chối
  const t = Date.parse(expiresAt);
  if (Number.isNaN(t)) return true;
  return t - EXPIRY_MARGIN_MS > now.getTime();
}

/**
 * Trả về access token dùng được.
 * - `force`: bỏ qua token hiện có, làm mới ngay (POST /zalo/refresh, hoặc sau khi Zalo trả -216/-220).
 */
export function ensureAccessToken(ctx: AppContext, opts: { force?: boolean } = {}): Promise<string> {
  const oa = effectiveOaSettings(ctx);
  if (!opts.force && oa.accessToken && tokenIsFresh(oa.expiresAt, ctx.now())) return Promise.resolve(oa.accessToken);
  if (!oa.refreshToken) {
    if (oa.accessToken && !opts.force) return Promise.resolve(oa.accessToken);
    return Promise.reject(
      oa.accessToken
        ? new HttpError(400, 'zalo_not_connected', 'Access token đã hết hạn và không có refresh token – hãy cấp quyền lại OA trong Cài đặt > Zalo.')
        : notConnectedError(),
    );
  }
  if (!oa.appId || !oa.appSecret) {
    return Promise.reject(new HttpError(400, 'zalo_not_connected', 'Thiếu App ID hoặc App Secret để làm mới access token Zalo OA.'));
  }

  const key = `${oa.appId}:${oa.oaId}`;
  let map = inflight.get(ctx);
  if (!map) {
    map = new Map();
    inflight.set(ctx, map);
  }
  const running = map.get(key);
  if (running) return running;

  const p = (async () => {
    try {
      const pair = await oauthRefresh(ctx.fetch, { appId: oa.appId, secret: oa.appSecret, refreshToken: oa.refreshToken });
      const expiresAt = new Date(ctx.now().getTime() + Math.max(60, pair.expiresIn - EXPIRY_SAFETY_S) * 1000).toISOString();
      saveOaSettings(ctx, { accessToken: pair.accessToken, refreshToken: pair.refreshToken || oa.refreshToken, expiresAt });
      return pair.accessToken;
    } catch (e) {
      if (e instanceof ZaloApiError) {
        throw new HttpError(400, 'zalo_token_refresh_failed', `Không làm mới được access token Zalo OA: ${e.message}. Hãy cấp quyền lại OA trong Cài đặt > Zalo.`, {
          code: e.code,
        });
      }
      throw e;
    } finally {
      map.delete(key);
    }
  })();
  map.set(key, p);
  return p;
}

/** Hàm làm mới bắt buộc dùng cho ZaloOaClient.onTokenRefresh (lỗi → null, để lỗi gốc của Zalo được báo) */
export async function forceRefreshOrNull(ctx: AppContext): Promise<string | null> {
  try {
    return await ensureAccessToken(ctx, { force: true });
  } catch {
    return null;
  }
}
