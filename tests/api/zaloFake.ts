/**
 * fetch giả lập cho các API Zalo (oauth.zaloapp.com, openapi.zalo.me, business.openapi.zalo.me).
 * Đăng ký handler theo `METHOD origin+pathname`; handler trả object (→ JSON 200) hoặc Response.
 */
import { createApp, type CreateAppOptions } from '../../src/server/app';

export interface FakeCall {
  url: URL;
  method: string;
  headers: Record<string, string>;
  body: string;
  json<T = Record<string, unknown>>(): T;
  form(): URLSearchParams;
}

export type FakeHandler = (call: FakeCall) => unknown;

export interface FakeZalo {
  fetch: typeof globalThis.fetch;
  calls: FakeCall[];
  /** đăng ký handler; `urlPrefix` = origin + pathname (không có query) */
  on(method: string, url: string, handler: FakeHandler): void;
  /** số lần gọi tới METHOD url */
  count(method: string, url: string): number;
  /** các lần gọi tới METHOD url */
  callsTo(method: string, url: string): FakeCall[];
}

function headersToObject(h: RequestInit['headers'] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h) return out;
  if (h instanceof Headers) {
    h.forEach((v, k) => (out[k.toLowerCase()] = v));
    return out;
  }
  const entries = Array.isArray(h) ? h : Object.entries(h);
  for (const [k, v] of entries) out[String(k).toLowerCase()] = String(v);
  return out;
}

export function makeFakeZalo(): FakeZalo {
  const handlers = new Map<string, FakeHandler>();
  const calls: FakeCall[] = [];
  const key = (method: string, url: string) => {
    const u = new URL(url);
    return `${method.toUpperCase()} ${u.origin}${u.pathname}`;
  };
  const fetchImpl = (async (input: Parameters<typeof globalThis.fetch>[0], init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(urlStr);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? init.body : init?.body ? String(init.body) : '';
    const call: FakeCall = {
      url,
      method,
      headers: headersToObject(init?.headers),
      body,
      json: <T,>() => JSON.parse(body) as T,
      form: () => new URLSearchParams(body),
    };
    calls.push(call);
    const h = handlers.get(`${method} ${url.origin}${url.pathname}`);
    if (!h) return new Response(JSON.stringify({ error: -404, message: `fake: no handler for ${method} ${url.origin}${url.pathname}` }), { status: 404 });
    const out = await h(call);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof globalThis.fetch;
  return {
    fetch: fetchImpl,
    calls,
    on: (method, url, handler) => void handlers.set(key(method, url), handler),
    count: (method, url) => calls.filter((c) => `${c.method} ${c.url.origin}${c.url.pathname}` === key(method, url)).length,
    callsTo: (method, url) => calls.filter((c) => `${c.method} ${c.url.origin}${c.url.pathname}` === key(method, url)),
  };
}

export const OAUTH_TOKEN = 'https://oauth.zaloapp.com/v4/oa/access_token';
export const OA_CS = 'https://openapi.zalo.me/v3.0/oa/message/cs';
export const OA_TEMPLATE = 'https://openapi.zalo.me/v3.0/oa/message/template';
export const OA_GETLIST = 'https://openapi.zalo.me/v3.0/oa/user/getlist';
export const OA_DETAIL = 'https://openapi.zalo.me/v3.0/oa/user/detail';
export const OA_GETOA = 'https://openapi.zalo.me/v2.0/oa/getoa';
export const ZBS_SEND = 'https://business.openapi.zalo.me/message/template';
export const ZBS_TEMPLATES = 'https://business.openapi.zalo.me/template/all';
export const ZBS_TEMPLATE_INFO = 'https://business.openapi.zalo.me/template/info/v2';

export const PUBLIC_BASE_URL = 'http://localhost:5173';

/** App test: DB :memory:, không mật khẩu, không đọc ZALO_* từ môi trường, fetch giả lập */
export function makeZaloTestApp(opts: { now?: () => Date } = {}) {
  const fake = makeFakeZalo();
  const appOpts: CreateAppOptions = {
    databasePath: ':memory:',
    quiet: true,
    fetch: fake.fetch,
    config: {
      appPassword: '',
      nodeEnv: 'test',
      databasePath: ':memory:',
      publicBaseUrl: PUBLIC_BASE_URL,
      zalo: { provider: '', appId: '', appSecret: '', oaId: '', accessToken: '', refreshToken: '' },
    },
  };
  if (opts.now) appOpts.now = opts.now;
  const { app, ctx } = createApp(appOpts);
  return { app, ctx, fake, request: (path: string, init?: RequestInit) => app.request(path, init) };
}
