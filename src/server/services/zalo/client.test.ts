import { describe, expect, it } from 'vitest';
import { ZaloOaClient, ZbsClient } from './client';
import { ZaloApiError, describeZaloError } from './errors';
import { buildTemplateData } from './znsData';

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

interface Seen {
  url: string;
  method: string;
  token: string;
  body: unknown;
}

function fakeFetch(handler: (seen: Seen) => unknown) {
  const seen: Seen[] = [];
  const fetch = async (url: string | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const s: Seen = { url: String(url), method: init?.method ?? 'GET', token: headers.access_token ?? '', body: init?.body ? JSON.parse(String(init.body)) : undefined };
    seen.push(s);
    const out = handler(s);
    return out instanceof Response ? out : jsonResponse(out);
  };
  return { fetch, seen };
}

describe('ZaloOaClient', () => {
  it('sendCsText gửi đúng body/header và trả message_id', async () => {
    const { fetch, seen } = fakeFetch(() => ({ error: 0, message: 'Success', data: { message_id: 'm1', user_id: 'u1', sent_time: '1' } }));
    const c = new ZaloOaClient({ fetch, getToken: async () => 'T' });
    const r = await c.sendCsText('u1', 'xin chào');
    expect(r.messageId).toBe('m1');
    expect(seen[0]).toMatchObject({ url: 'https://openapi.zalo.me/v3.0/oa/message/cs', method: 'POST', token: 'T', body: { recipient: { user_id: 'u1' }, message: { text: 'xin chào' } } });
  });

  it('error ≠ 0 → ZaloApiError với thông điệp tiếng Việt', async () => {
    const { fetch } = fakeFetch(() => ({ error: -213, message: 'User has not followed OA' }));
    const c = new ZaloOaClient({ fetch, getToken: async () => 'T' });
    const err = await c.sendCsText('u1', 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ZaloApiError);
    const z = err as ZaloApiError;
    expect(z.code).toBe(-213);
    expect(z.message).toContain('chưa quan tâm');
    expect(z.message).toContain('-213');
    expect(z.isTokenError).toBe(false);
    expect(describeZaloError('oa', -224, 'x')).toContain('gói dịch vụ');
    expect(describeZaloError('zns', -108, '')).toContain('84');
    expect(describeZaloError('oa', -9999, 'lạ')).toContain('-9999');
  });

  it('-216/-220 → onTokenRefresh đúng 1 lần rồi gọi lại; vẫn lỗi → ném lỗi gốc', async () => {
    let refreshes = 0;
    const { fetch, seen } = fakeFetch((s) => (s.token === 'NEW' ? { error: 0, data: { message_id: 'ok' } } : { error: -220, message: 'expired' }));
    const c = new ZaloOaClient({ fetch, getToken: async () => 'OLD', onTokenRefresh: async () => (++refreshes, 'NEW') });
    expect((await c.sendCsText('u', 'x')).messageId).toBe('ok');
    expect(refreshes).toBe(1);
    expect(seen.map((s) => s.token)).toEqual(['OLD', 'NEW']);

    const always = fakeFetch(() => ({ error: -216, message: 'invalid' }));
    let n = 0;
    const c2 = new ZaloOaClient({ fetch: always.fetch, getToken: async () => 'A', onTokenRefresh: async () => (++n, 'B') });
    await expect(c2.sendCsText('u', 'x')).rejects.toMatchObject({ code: -216 });
    expect(n).toBe(1);
    expect(always.seen).toHaveLength(2);

    // không làm mới được → báo lỗi gốc, không gọi lại
    const c3 = new ZaloOaClient({ fetch: always.fetch, getToken: async () => 'A', onTokenRefresh: async () => null });
    await expect(c3.sendCsText('u', 'x')).rejects.toMatchObject({ code: -216 });
  });

  it('listFollowers / userDetail: mã hoá tham số data, chuẩn hoá SĐT số hoặc chuỗi', async () => {
    const { fetch, seen } = fakeFetch((s) => {
      if (s.url.includes('/user/getlist')) return { error: 0, data: { total: 1, count: 1, offset: 0, users: [{ user_id: '42' }] } };
      return { error: 0, data: { user_id: '42', display_name: 'Tên', avatar: 'a', user_is_follower: true, shared_info: { phone: 84912345678 }, user_last_interaction_date: '01/01/2026' } };
    });
    const c = new ZaloOaClient({ fetch, getToken: async () => 'T' });
    const page = await c.listFollowers(0, 50);
    expect(page).toEqual({ total: 1, count: 1, offset: 0, users: ['42'] });
    const u = new URL(seen[0]!.url);
    expect(JSON.parse(u.searchParams.get('data')!)).toEqual({ offset: 0, count: 50, is_follower: true });
    const d = await c.userDetail('42');
    expect(d).toMatchObject({ userId: '42', displayName: 'Tên', phone: '0912345678', isFollower: true, lastInteractionDate: '01/01/2026' });
    expect(JSON.parse(new URL(seen[1]!.url).searchParams.get('data')!)).toEqual({ user_id: '42' });
  });

  it('oaInfo trả null khi lỗi; HTTP lỗi không JSON → ZaloApiError', async () => {
    const c = new ZaloOaClient({ fetch: async () => new Response('oops', { status: 500 }), getToken: async () => 'T' });
    expect(await c.oaInfo()).toBeNull();
    await expect(c.quota('u')).rejects.toBeInstanceOf(ZaloApiError);
  });
});

describe('ZbsClient', () => {
  it('sendTemplateByPhone gửi phone 84…, template_id, template_data, tracking_id; -124 → refresh', async () => {
    let n = 0;
    const { fetch, seen } = fakeFetch((s) => (s.token === 'B' ? { error: 0, data: { msg_id: 'z1', sent_time: '1' } } : { error: -124, message: 'bad token' }));
    const c = new ZbsClient({ fetch, getToken: async () => 'A', onTokenRefresh: async () => (++n, 'B') });
    const r = await c.sendTemplateByPhone('84912345678', '55', { a: '1' }, 'cn-1-2');
    expect(r.msgId).toBe('z1');
    expect(n).toBe(1);
    expect(seen[0]).toMatchObject({ url: 'https://business.openapi.zalo.me/message/template', body: { phone: '84912345678', template_id: '55', template_data: { a: '1' }, tracking_id: 'cn-1-2' } });
  });

  it('listTemplates / templateInfo', async () => {
    const { fetch, seen } = fakeFetch((s) =>
      s.url.includes('/template/all')
        ? { error: 0, data: [{ templateId: 7, templateName: 'T7', status: 'ENABLE' }] }
        : { error: 0, data: { templateId: 7, templateName: 'T7', status: 'ENABLE', listParams: [{ name: 'x', require: true, type: 'STRING' }], price_sdt: '200', templateTag: 'CUSTOMER_CARE' } },
    );
    const c = new ZbsClient({ fetch, getToken: async () => 'T' });
    expect(await c.listTemplates()).toEqual([{ templateId: '7', templateName: 'T7', status: 'ENABLE', createdTime: '', templateQuality: '' }]);
    expect(new URL(seen[0]!.url).searchParams.get('status')).toBe('1');
    const d = await c.templateInfo('7');
    expect(d.listParams).toEqual([{ name: 'x', require: true, type: 'STRING', maxLength: null, minLength: null, acceptNull: false }]);
    expect(d.priceSdt).toBe('200');
    expect(d.templateTag).toBe('CUSTOMER_CARE');
  });
});

describe('buildTemplateData', () => {
  it('map rỗng → toàn bộ context; map khoá → giá trị; biểu thức {{...}} → render', () => {
    const ctx = { ten_hs: 'An', lop: '7A', diem: '4,5' };
    expect(buildTemplateData({ templateId: '1', paramMap: {} }, ctx)).toEqual(ctx);
    expect(buildTemplateData({ templateId: '1', paramMap: { student: 'ten_hs', info: 'Lớp {{lop}} – {{diem}}', missing: 'khong_co' } }, ctx)).toEqual({
      student: 'An',
      info: 'Lớp 7A – 4,5',
      missing: '',
    });
  });
});
