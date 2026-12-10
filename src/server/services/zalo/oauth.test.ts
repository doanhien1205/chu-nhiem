import { describe, expect, it } from 'vitest';
import { ZaloApiError } from './errors';
import { codeChallenge, exchangeCode, generateCodeVerifier, permissionUrl, refreshToken } from './oauth';

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('PKCE', () => {
  it('code_verifier dài 43 ký tự base64url, mỗi lần khác nhau', () => {
    const a = generateCodeVerifier();
    const b = generateCodeVerifier();
    expect(a).toHaveLength(43);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it('code_challenge = base64url(sha256(verifier)) – vector RFC 7636', () => {
    expect(codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('permissionUrl có đủ app_id, redirect_uri, code_challenge, state', () => {
    const u = new URL(permissionUrl('123', 'https://x.vn/api/zalo/oauth/callback', 'CH', 'ST'));
    expect(u.origin + u.pathname).toBe('https://oauth.zaloapp.com/v4/oa/permission');
    expect(Object.fromEntries(u.searchParams)).toEqual({ app_id: '123', redirect_uri: 'https://x.vn/api/zalo/oauth/callback', code_challenge: 'CH', state: 'ST' });
  });
});

describe('exchangeCode / refreshToken', () => {
  it('POST form-urlencoded với header secret_key; parse expires_in dạng chuỗi', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetch = async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return jsonResponse({ access_token: 'A', refresh_token: 'R', expires_in: '90000' });
    };
    const pair = await exchangeCode(fetch, { appId: '1', secret: 'S', code: 'C', codeVerifier: 'V' });
    expect(pair).toEqual({ accessToken: 'A', refreshToken: 'R', expiresIn: 90000 });
    expect(calls[0]!.url).toBe('https://oauth.zaloapp.com/v4/oa/access_token');
    expect((calls[0]!.init.headers as Record<string, string>).secret_key).toBe('S');
    expect(new URLSearchParams(String(calls[0]!.init.body)).get('grant_type')).toBe('authorization_code');

    await refreshToken(fetch, { appId: '1', secret: 'S', refreshToken: 'R0' });
    const f = new URLSearchParams(String(calls[1]!.init.body));
    expect(f.get('grant_type')).toBe('refresh_token');
    expect(f.get('refresh_token')).toBe('R0');
    expect(f.get('app_id')).toBe('1');
  });

  it('phản hồi lỗi → ZaloApiError với mã và thông điệp', async () => {
    const fetch = async () => jsonResponse({ error: -14014, error_name: 'Invalid code', error_description: 'expired' });
    await expect(refreshToken(fetch, { appId: '1', secret: 'S', refreshToken: 'R' })).rejects.toMatchObject({ code: -14014, kind: 'oauth' });
    const bad = async () => new Response('<html>', { status: 502 });
    await expect(exchangeCode(bad, { appId: '1', secret: 'S', code: 'C', codeVerifier: 'V' })).rejects.toBeInstanceOf(ZaloApiError);
    const down = async () => {
      throw new Error('ECONNREFUSED');
    };
    await expect(exchangeCode(down, { appId: '1', secret: 'S', code: 'C', codeVerifier: 'V' })).rejects.toThrow(/không kết nối được/);
  });
});
