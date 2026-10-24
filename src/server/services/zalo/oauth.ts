/**
 * OAuth v4 cho Zalo OA (PKCE) – docs/research/zalo-api.md mục 1.2.
 * - code_verifier: 43 ký tự base64url; code_challenge = base64url(sha256(verifier)) (không padding, RFC 7636 S256)
 * - Đổi code / làm mới token: POST https://oauth.zaloapp.com/v4/oa/access_token (x-www-form-urlencoded, header secret_key)
 */
import { createHash, randomBytes } from 'node:crypto';
import { ZaloApiError } from './errors';
import type { FetchLike } from './types';

export const OAUTH_BASE_URL = 'https://oauth.zaloapp.com';
export const OAUTH_PERMISSION_URL = `${OAUTH_BASE_URL}/v4/oa/permission`;
export const OAUTH_TOKEN_URL = `${OAUTH_BASE_URL}/v4/oa/access_token`;

export function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** code_verifier 43 ký tự (32 byte ngẫu nhiên → base64url) */
export function generateCodeVerifier(): string {
  return base64url(randomBytes(32));
}

/** code_challenge = base64url(SHA-256(ASCII(code_verifier))) */
export function codeChallenge(verifier: string): string {
  return base64url(createHash('sha256').update(verifier, 'ascii').digest());
}

/** state ngẫu nhiên chống CSRF */
export function generateState(): string {
  return randomBytes(16).toString('hex');
}

/** URL yêu cầu OA admin cấp quyền cho ứng dụng */
export function permissionUrl(appId: string, redirectUri: string, challenge: string, state: string): string {
  const q = new URLSearchParams({ app_id: appId, redirect_uri: redirectUri, code_challenge: challenge, state });
  return `${OAUTH_PERMISSION_URL}?${q.toString()}`;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** số giây hiệu lực (Zalo trả chuỗi, vd "90000" = 25 giờ) */
  expiresIn: number;
}

interface TokenResponseBody {
  access_token?: string;
  refresh_token?: string;
  expires_in?: string | number;
  error?: number | string;
  error_name?: string;
  error_description?: string;
  error_reason?: string;
  message?: string;
}

async function postTokenRequest(fetch: FetchLike, secret: string, form: Record<string, string>): Promise<TokenPair> {
  let res: Response;
  try {
    res = await fetch(OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', secret_key: secret },
      body: new URLSearchParams(form).toString(),
    });
  } catch (e) {
    throw new ZaloApiError(-1, `không kết nối được tới oauth.zaloapp.com (${e instanceof Error ? e.message : String(e)})`, 'oauth');
  }
  let body: TokenResponseBody;
  try {
    body = (await res.json()) as TokenResponseBody;
  } catch {
    throw new ZaloApiError(-1, `phản hồi không hợp lệ từ Zalo (HTTP ${res.status})`, 'oauth');
  }
  if (body.access_token) {
    const expiresIn = Number(body.expires_in);
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token ?? '',
      expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 90000,
    };
  }
  const code = Number(body.error ?? (res.ok ? -1 : -res.status));
  const msg = [body.error_name, body.error_description ?? body.error_reason ?? body.message].filter(Boolean).join(': ');
  throw new ZaloApiError(Number.isFinite(code) ? code : -1, msg || `HTTP ${res.status}`, 'oauth');
}

/** Đổi authorization code (từ callback) lấy cặp token */
export function exchangeCode(
  fetch: FetchLike,
  args: { appId: string; secret: string; code: string; codeVerifier: string },
): Promise<TokenPair> {
  return postTokenRequest(fetch, args.secret, {
    code: args.code,
    app_id: args.appId,
    grant_type: 'authorization_code',
    code_verifier: args.codeVerifier,
  });
}

/** Làm mới access token bằng refresh token (refresh token chỉ dùng được 1 lần – luôn lưu cặp mới) */
export function refreshToken(fetch: FetchLike, args: { appId: string; secret: string; refreshToken: string }): Promise<TokenPair> {
  return postTokenRequest(fetch, args.secret, {
    refresh_token: args.refreshToken,
    app_id: args.appId,
    grant_type: 'refresh_token',
  });
}
