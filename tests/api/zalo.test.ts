import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { seedDatabase } from '../../src/server/db/seed-data';
import { guardians, messages, students, zaloFollowers } from '../../src/server/db/schema';
import { SETTING_KEYS } from '../../src/server/services/settings';
import { codeChallenge } from '../../src/server/services/zalo/oauth';
import { signEvent } from '../../src/server/services/zalo/webhook';
import type { AppSettings, StudentWithGuardians, ZaloFollower, ZaloOAuthUrl, ZaloStatus, ZaloSyncResult, ZaloTestSendResult, ZnsTemplateInfo } from '../../src/shared/types';
import { json, jsonInit, type ApiErrorBody } from './helpers';
import { OAUTH_TOKEN, OA_DETAIL, OA_GETLIST, OA_GETOA, PUBLIC_BASE_URL, ZBS_TEMPLATES, ZBS_TEMPLATE_INFO, makeZaloTestApp } from './zaloFake';

const FUTURE = '2030-01-01T00:00:00.000Z';

async function seededApp() {
  const t = makeZaloTestApp();
  seedDatabase(t.ctx.db);
  const hs001 = t.ctx.db.select().from(students).where(eq(students.code, 'HS001')).get()!;
  const student = await json<StudentWithGuardians>(await t.request(`/api/students/${hs001.id}`));
  return { ...t, student };
}

function connectOa(t: ReturnType<typeof makeZaloTestApp>, extra: Partial<Record<string, unknown>> = {}) {
  t.ctx.settings.set(SETTING_KEYS.zaloOa, {
    appId: 'app1',
    appSecret: 'secret1',
    oaId: 'oa1',
    accessToken: 'at1',
    refreshToken: 'rt1',
    expiresAt: FUTURE,
    oaName: 'OA Test',
    oaSecretKey: '',
    oauthState: null,
    ...extra,
  });
}

const postWebhook = (t: ReturnType<typeof makeZaloTestApp>, event: Record<string, unknown>, signature?: string) =>
  t.request('/api/zalo/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(signature ? { 'X-ZEvent-Signature': signature } : {}) },
    body: JSON.stringify(event),
  });

describe('API /zalo – cấu hình', () => {
  it('GET /zalo/status mặc định: manual, chưa cấu hình OA, có webhookUrl/redirectUri', async () => {
    const { request } = makeZaloTestApp();
    const s = await json<ZaloStatus>(await request('/api/zalo/status'));
    expect(s.provider).toBe('manual');
    expect(s.oa).toMatchObject({ configured: false, hasAccessToken: false, hasRefreshToken: false, hasAppSecret: false, hasOaSecretKey: false, oaName: null });
    expect(s.oa.webhookUrl).toBe(`${PUBLIC_BASE_URL}/api/zalo/webhook`);
    expect(s.oa.redirectUri).toBe(`${PUBLIC_BASE_URL}/api/zalo/oauth/callback`);
    expect(s.zns.enabled).toBe(false);
    expect(s.followers).toBe(0);
  });

  it('PUT /zalo/config lưu provider/OA/ZNS; GET /settings phản ánh (không lộ secret); PUT /settings dùng cùng logic', async () => {
    const { request, ctx } = makeZaloTestApp();
    const s = await json<ZaloStatus>(
      await request('/api/zalo/config', jsonInit('PUT', { provider: 'oa', oa: { appId: 'app1', appSecret: 'sec', oaId: 'oa1', oaSecretKey: 'oakey', accessToken: 'tok' }, zns: { enabled: true } })),
    );
    expect(s.provider).toBe('oa');
    expect(s.oa).toMatchObject({ configured: true, appId: 'app1', oaId: 'oa1', hasAppSecret: true, hasOaSecretKey: true, hasAccessToken: true, hasRefreshToken: false });
    expect(s.oa.expiresAt).toBeTruthy();
    expect(s.zns.enabled).toBe(true);
    const raw = JSON.stringify(s);
    expect(raw).not.toContain('sec"');
    expect(raw).not.toContain('oakey');
    expect(raw).not.toContain('tok"');

    const settings = await json<AppSettings>(await request('/api/settings'));
    expect(settings.zalo.oa).toMatchObject({ appId: 'app1', hasAppSecret: true, hasOaSecretKey: true, hasAccessToken: true });
    expect(ctx.settings.zaloOa().oaSecretKey).toBe('oakey');

    // PUT /settings phần zalo đi qua applyZaloConfig
    const s2 = await json<AppSettings>(await request('/api/settings', jsonInit('PUT', { zalo: { provider: 'mock', oa: { accessToken: '' } } })));
    expect(s2.zalo.provider).toBe('mock');
    expect(s2.zalo.oa.hasAccessToken).toBe(false);
    expect(s2.zalo.oa.expiresAt).toBeNull();
    expect(s2.zalo.oa.appId).toBe('app1');
    expect(s2.zalo.oa.hasOaSecretKey).toBe(true);
  });
});

describe('API /zalo – OAuth v4 (PKCE)', () => {
  it('GET /zalo/oauth/url tạo verifier/state lưu trong cài đặt, URL chứa code_challenge S256', async () => {
    const { request, ctx } = makeZaloTestApp();
    expect((await request('/api/zalo/oauth/url')).status).toBe(400);
    await request('/api/zalo/config', jsonInit('PUT', { oa: { appId: 'app1', appSecret: 'sec' } }));
    const r = await json<ZaloOAuthUrl>(await request('/api/zalo/oauth/url'));
    const u = new URL(r.url);
    expect(u.origin + u.pathname).toBe('https://oauth.zaloapp.com/v4/oa/permission');
    expect(u.searchParams.get('app_id')).toBe('app1');
    expect(u.searchParams.get('redirect_uri')).toBe(`${PUBLIC_BASE_URL}/api/zalo/oauth/callback`);
    expect(u.searchParams.get('state')).toBe(r.state);
    const st = ctx.settings.zaloOa().oauthState!;
    expect(st.state).toBe(r.state);
    expect(st.codeVerifier).toHaveLength(43);
    expect(u.searchParams.get('code_challenge')).toBe(codeChallenge(st.codeVerifier));
  });

  it('GET /zalo/oauth/callback đổi code (form + header secret_key), lưu token/oaId/oaName, xoá oauthState, redirect về Cài đặt', async () => {
    const { request, ctx, fake } = makeZaloTestApp();
    await request('/api/zalo/config', jsonInit('PUT', { oa: { appId: 'app1', appSecret: 'sec' } }));
    const { state } = await json<ZaloOAuthUrl>(await request('/api/zalo/oauth/url'));
    const verifier = ctx.settings.zaloOa().oauthState!.codeVerifier;
    fake.on('POST', OAUTH_TOKEN, (call) => {
      expect(call.headers['secret_key']).toBe('sec');
      expect(call.headers['content-type']).toContain('application/x-www-form-urlencoded');
      const f = call.form();
      expect(f.get('grant_type')).toBe('authorization_code');
      expect(f.get('code')).toBe('CODE123');
      expect(f.get('app_id')).toBe('app1');
      expect(f.get('code_verifier')).toBe(verifier);
      return { access_token: 'AT', refresh_token: 'RT', expires_in: '90000' };
    });
    fake.on('GET', OA_GETOA, () => ({ error: 0, data: { oa_id: 'oa-from-api', name: 'Trường THCS Thử Nghiệm' } }));

    // state sai → lỗi, không đổi code
    const bad = await request(`/api/zalo/oauth/callback?code=CODE123&oa_id=oa9&state=sai`);
    expect(bad.status).toBe(302);
    expect(bad.headers.get('location')).toContain(`${PUBLIC_BASE_URL}/cai-dat?zalo=error&message=`);
    expect(fake.count('POST', OAUTH_TOKEN)).toBe(0);

    const ok = await request(`/api/zalo/oauth/callback?code=CODE123&oa_id=oa9&state=${state}`);
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toBe(`${PUBLIC_BASE_URL}/cai-dat?zalo=connected`);
    const oa = ctx.settings.zaloOa();
    expect(oa).toMatchObject({ accessToken: 'AT', refreshToken: 'RT', oaId: 'oa9', oaName: 'Trường THCS Thử Nghiệm', oauthState: null });
    expect(Date.parse(oa.expiresAt!)).toBeGreaterThan(Date.now() + 80000 * 1000);
    const s = await json<ZaloStatus>(await request('/api/zalo/status'));
    expect(s.oa).toMatchObject({ configured: true, hasAccessToken: true, hasRefreshToken: true, oaName: 'Trường THCS Thử Nghiệm' });

    // callback lần nữa (state đã xoá) → lỗi
    const again = await request(`/api/zalo/oauth/callback?code=CODE123&state=${state}`);
    expect(again.headers.get('location')).toContain('zalo=error');
  });

  it('callback khi Zalo trả lỗi đổi code → redirect zalo=error kèm thông điệp', async () => {
    const { request, fake } = makeZaloTestApp();
    await request('/api/zalo/config', jsonInit('PUT', { oa: { appId: 'app1', appSecret: 'sec' } }));
    const { state } = await json<ZaloOAuthUrl>(await request('/api/zalo/oauth/url'));
    fake.on('POST', OAUTH_TOKEN, () => ({ error: -14014, error_name: 'Invalid authorization code', error_description: 'code expired' }));
    const res = await request(`/api/zalo/oauth/callback?code=X&state=${state}`);
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.searchParams.get('zalo')).toBe('error');
    expect(loc.searchParams.get('message')).toContain('-14014');
  });

  it('POST /zalo/refresh làm mới bằng refresh token; không có refresh token → 400 zalo_not_connected', async () => {
    const t = makeZaloTestApp();
    const { request, ctx, fake } = t;
    const r0 = await request('/api/zalo/refresh', { method: 'POST' });
    expect(r0.status).toBe(400);
    expect((await json<ApiErrorBody>(r0)).error.code).toBe('zalo_not_connected');

    connectOa(t);
    fake.on('POST', OAUTH_TOKEN, () => ({ access_token: 'AT2', refresh_token: 'RT2', expires_in: '90000' }));
    const s = await json<ZaloStatus>(await request('/api/zalo/refresh', { method: 'POST' }));
    expect(s.oa.hasAccessToken).toBe(true);
    expect(ctx.settings.zaloOa()).toMatchObject({ accessToken: 'AT2', refreshToken: 'RT2' });

    fake.on('POST', OAUTH_TOKEN, () => ({ error: -14020, error_name: 'Invalid refresh token' }));
    const r2 = await request('/api/zalo/refresh', { method: 'POST' });
    expect(r2.status).toBe(400);
    expect((await json<ApiErrorBody>(r2)).error.code).toBe('zalo_token_refresh_failed');
  });
});

describe('API /zalo/webhook', () => {
  it('có OA secret key: thiếu/sai chữ ký → 401; chữ ký đúng → 200 {ok:true}; không có secret → nhận không cần chữ ký', async () => {
    const t = makeZaloTestApp();
    connectOa(t, { oaSecretKey: 'oakey' });
    const event = { app_id: 'app1', event_name: 'follow', follower: { id: 'u1' }, timestamp: '1700000000000' };
    expect((await postWebhook(t, event)).status).toBe(401);
    expect((await postWebhook(t, event, 'deadbeef')).status).toBe(401);
    const raw = JSON.stringify(event);
    const sig = signEvent(raw, 'app1', 'oakey');
    const ok = await t.request('/api/zalo/webhook', { method: 'POST', headers: { 'X-ZEvent-Signature': sig }, body: raw });
    expect(ok.status).toBe(200);
    expect(await json(ok)).toEqual({ ok: true });
    expect(t.ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u1')).get()).toBeDefined();

    const t2 = makeZaloTestApp();
    expect((await postWebhook(t2, event)).status).toBe(200);
    const bad = await t2.request('/api/zalo/webhook', { method: 'POST', body: 'không phải json' });
    expect(bad.status).toBe(400);
  });

  it('user_submit_info ghép phụ huynh theo SĐT (84… → 0…), idempotent; unfollow bỏ ghép; user_withdraw xoá', async () => {
    const t = await seededApp();
    const { ctx, student } = t;
    const primary = student.guardians.find((g) => g.isPrimary)!;
    const phone84 = `84${primary.phone.slice(1)}`;
    const ev = { app_id: 'app1', event_name: 'user_submit_info', sender: { id: 'u-submit' }, timestamp: '1', info: { name: 'Phụ huynh A', phone: phone84 } };
    expect((await postWebhook(t, ev)).status).toBe(200);
    expect((await postWebhook(t, ev)).status).toBe(200);
    const rows = ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-submit')).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ phone: primary.phone, guardianId: primary.id, displayName: 'Phụ huynh A' });
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, primary.id)).get()!.zaloUserId).toBe('u-submit');
    const list = await json<ZaloFollower[]>(await t.request('/api/zalo/followers'));
    expect(list.find((f) => f.userId === 'u-submit')).toMatchObject({ guardianId: primary.id, phone: primary.phone });
    const status = await json<ZaloStatus>(await t.request('/api/zalo/status'));
    expect(status.matchedFollowers).toBe(1);

    await postWebhook(t, { app_id: 'app1', event_name: 'unfollow', follower: { id: 'u-submit' }, timestamp: '2' });
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-submit')).get()!.guardianId).toBeNull();
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, primary.id)).get()!.zaloUserId).toBeNull();

    // quan tâm lại → tự ghép lại theo SĐT đã chia sẻ
    await postWebhook(t, { app_id: 'app1', event_name: 'follow', follower: { id: 'u-submit' }, timestamp: '3' });
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-submit')).get()!.guardianId).toBe(primary.id);

    await postWebhook(t, { app_id: 'app1', event_name: 'user_withdraw', user_id: 'u-submit', timestamp: '4' });
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-submit')).get()).toBeUndefined();
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, primary.id)).get()!.zaloUserId).toBeNull();
  });

  it('user_send_text "#HS001" ghép với phụ huynh chính của học sinh; tin thường chỉ ghi nhận người dùng', async () => {
    const t = await seededApp();
    const { ctx, student } = t;
    const primary = student.guardians.find((g) => g.isPrimary)!;
    await postWebhook(t, { app_id: 'app1', event_name: 'user_send_text', sender: { id: 'u-text' }, message: { text: 'xin chào', msg_id: '1' }, timestamp: '1' });
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-text')).get()!.guardianId).toBeNull();
    await postWebhook(t, { app_id: 'app1', event_name: 'user_send_text', sender: { id: 'u-text' }, message: { text: '#hs001 Nguyễn Văn A', msg_id: '2' }, timestamp: '2' });
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-text')).get()!.guardianId).toBe(primary.id);
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, primary.id)).get()!.zaloUserId).toBe('u-text');
    // mã không tồn tại → không ghép, không lỗi
    const r = await postWebhook(t, { app_id: 'app1', event_name: 'user_send_text', sender: { id: 'u-text2' }, message: { text: '#KHONGCO' }, timestamp: '3' });
    expect(r.status).toBe(200);
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'u-text2')).get()!.guardianId).toBeNull();
  });
});

describe('API /zalo – người quan tâm', () => {
  it('POST /zalo/followers/sync phân trang getlist, lấy chi tiết, tự ghép theo shared_info.phone', async () => {
    const t = await seededApp();
    const { request, ctx, fake, student } = t;
    connectOa(t);
    const primary = student.guardians.find((g) => g.isPrimary)!;
    fake.on('GET', OA_GETLIST, (call) => {
      const data = JSON.parse(call.url.searchParams.get('data')!) as { offset: number; count: number; is_follower: boolean };
      expect(data.is_follower).toBe(true);
      expect(data.count).toBe(50);
      expect(call.headers['access_token']).toBe('at1');
      return { error: 0, data: { total: 2, count: 2, offset: data.offset, users: data.offset === 0 ? [{ user_id: 'f1' }, { user_id: 'f2' }] : [] } };
    });
    fake.on('GET', OA_DETAIL, (call) => {
      const { user_id } = JSON.parse(call.url.searchParams.get('data')!) as { user_id: string };
      if (user_id === 'f1') {
        return { error: 0, data: { user_id: 'f1', display_name: 'Phụ huynh F1', avatar: 'http://a/f1.jpg', user_is_follower: true, shared_info: { phone: Number(`84${primary.phone.slice(1)}`) } } };
      }
      return { error: 0, data: { user_id: 'f2', display_name: 'Người lạ', avatar: '', user_is_follower: true, shared_info: {} } };
    });
    const r = await json<ZaloSyncResult>(await request('/api/zalo/followers/sync', { method: 'POST' }));
    expect(r).toEqual({ total: 2, matched: 1 });
    expect(fake.count('GET', OA_GETLIST)).toBe(1);
    expect(fake.count('GET', OA_DETAIL)).toBe(2);
    const list = await json<ZaloFollower[]>(await request('/api/zalo/followers'));
    expect(list.find((f) => f.userId === 'f1')).toMatchObject({ displayName: 'Phụ huynh F1', phone: primary.phone, guardianId: primary.id, avatar: 'http://a/f1.jpg' });
    expect(list.find((f) => f.userId === 'f2')).toMatchObject({ displayName: 'Người lạ', guardianId: null });
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, primary.id)).get()!.zaloUserId).toBe('f1');

    // lỗi API (chưa đăng ký) → 502 có thông điệp tiếng Việt
    fake.on('GET', OA_GETLIST, () => ({ error: -212, message: 'App has not registed this api' }));
    const bad = await request('/api/zalo/followers/sync', { method: 'POST' });
    expect(bad.status).toBe(502);
    expect((await json<ApiErrorBody>(bad)).error.message).toContain('chưa đăng ký');
  });

  it('PUT /zalo/followers/:userId/match ghép/bỏ ghép, giữ ánh xạ 1-1', async () => {
    const t = await seededApp();
    const { request, ctx, student } = t;
    const [g1, g2] = student.guardians;
    await postWebhook(t, { event_name: 'follow', follower: { id: 'm1' }, timestamp: '1' });
    await postWebhook(t, { event_name: 'follow', follower: { id: 'm2' }, timestamp: '1' });
    const f = await json<ZaloFollower>(await request('/api/zalo/followers/m1/match', jsonInit('PUT', { guardianId: g1!.id })));
    expect(f.guardianId).toBe(g1!.id);
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, g1!.id)).get()!.zaloUserId).toBe('m1');
    // m2 ghép cùng phụ huynh → m1 bị bỏ ghép
    await request('/api/zalo/followers/m2/match', jsonInit('PUT', { guardianId: g1!.id }));
    expect(ctx.db.select().from(zaloFollowers).where(eq(zaloFollowers.userId, 'm1')).get()!.guardianId).toBeNull();
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, g1!.id)).get()!.zaloUserId).toBe('m2');
    const un = await json<ZaloFollower>(await request('/api/zalo/followers/m2/match', jsonInit('PUT', { guardianId: null })));
    expect(un.guardianId).toBeNull();
    expect(ctx.db.select().from(guardians).where(eq(guardians.id, g1!.id)).get()!.zaloUserId).toBeNull();
    expect((await request('/api/zalo/followers/khong-co/match', jsonInit('PUT', { guardianId: g1!.id }))).status).toBe(404);
    expect((await request('/api/zalo/followers/m1/match', jsonInit('PUT', { guardianId: 999999 }))).status).toBe(404);
    if (g2) {
      await request('/api/zalo/followers/m1/match', jsonInit('PUT', { guardianId: g2.id }));
      expect(ctx.db.select().from(guardians).where(eq(guardians.id, g2.id)).get()!.zaloUserId).toBe('m1');
    }
  });
});

describe('API /zalo – ZNS và gửi thử', () => {
  it('GET /zalo/zns/templates liệt kê mẫu đã duyệt kèm tham số (template/info/v2)', async () => {
    const t = makeZaloTestApp();
    const { request, fake } = t;
    connectOa(t);
    fake.on('GET', ZBS_TEMPLATES, (call) => {
      expect(call.url.searchParams.get('status')).toBe('1');
      return { error: 0, data: [{ templateId: 101, templateName: 'Thông báo điểm', status: 'ENABLE', templateQuality: 'HIGH' }], metadata: { total: 1 } };
    });
    fake.on('GET', ZBS_TEMPLATE_INFO, (call) => {
      expect(call.url.searchParams.get('template_id')).toBe('101');
      return { error: 0, data: { templateId: 101, templateName: 'Thông báo điểm', status: 'ENABLE', listParams: [{ name: 'ten_hs', require: true, type: 'STRING', maxLength: 30 }, { name: 'diem', require: false, type: 'NUMBER' }] } };
    });
    const list = await json<ZnsTemplateInfo[]>(await request('/api/zalo/zns/templates'));
    expect(list).toEqual([{ templateId: '101', templateName: 'Thông báo điểm', status: 'ENABLE', params: [{ name: 'ten_hs', type: 'STRING', require: true }, { name: 'diem', type: 'NUMBER', require: false }] }]);

    fake.on('GET', ZBS_TEMPLATES, () => ({ error: -124, message: 'Access token invalid' }));
    fake.on('POST', OAUTH_TOKEN, () => ({ error: -14020, error_name: 'Invalid refresh token' }));
    const bad = await request('/api/zalo/zns/templates');
    expect(bad.status).toBe(502);
  });

  it('POST /zalo/test-send qua kênh manual → manual_pending + deep link, ghi log studentId null; thiếu người nhận → 400', async () => {
    const { request, ctx } = makeZaloTestApp();
    const r = await json<ZaloTestSendResult>(await request('/api/zalo/test-send', jsonInit('POST', { phone: '0912 345 678', body: 'Tin thử' })));
    expect(r).toEqual({ status: 'manual_pending', channel: 'manual', deepLink: 'https://zalo.me/84912345678', error: null });
    const row = ctx.db.select().from(messages).all().at(-1)!;
    expect(row).toMatchObject({ studentId: null, guardianId: null, recipientPhone: '0912345678', body: 'Tin thử', status: 'manual_pending' });
    expect((await request('/api/zalo/test-send', jsonInit('POST', { body: 'x' }))).status).toBe(400);
    expect((await request('/api/zalo/test-send', jsonInit('POST', { phone: '123', body: 'x' }))).status).toBe(400);
    const mock = await json<ZaloTestSendResult>(await request('/api/zalo/test-send', jsonInit('POST', { userId: 'u1', body: 'x', channel: 'mock' })));
    expect(mock.status).toBe('sent');
  });
});
