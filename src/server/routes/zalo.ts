import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { AppContext } from '../context';
import { channelSchema, phoneSchema, zaloConfigSchema } from '../../shared/schemas';
import type { ZaloFollower, ZaloOAuthUrl, ZaloTestSendResult, ZnsTemplateInfo } from '../../shared/types';
import { HttpError, badRequest, notFound, unauthorized, zodHook } from '../lib/errors';
import { toInt } from '../lib/util';
import { toZaloFollower } from '../services/mappers';
import { requireGuardianRow } from '../services/students';
import { sendTestMessage } from '../services/messaging';
import { ZbsClient } from '../services/zalo/client';
import { applyZaloConfig, effectiveOaSettings, oauthRedirectUri, saveOaSettings, zaloStatus } from '../services/zalo/config';
import { ZaloApiError } from '../services/zalo/errors';
import { getFollower, linkFollowerToGuardian, listFollowerRows, oaClientFor, syncFollowers } from '../services/zalo/followers';
import { codeChallenge, exchangeCode, generateCodeVerifier, generateState, permissionUrl } from '../services/zalo/oauth';
import { ensureAccessToken, forceRefreshOrNull } from '../services/zalo/tokenStore';
import { handleEvent, verifySignature } from '../services/zalo/webhook';

const matchSchema = z.object({ guardianId: z.number().int().positive().nullable() });
const testSendSchema = z.object({
  phone: phoneSchema.optional(),
  userId: z.string().trim().max(50).optional(),
  body: z.string().trim().min(1).max(2000),
  channel: channelSchema.optional(),
  templateKey: z.string().trim().max(50).optional(),
  params: z.record(z.string(), z.string()).default({}),
});

/** Authorization code của Zalo chỉ dùng được trong 10 phút */
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
/** Số mẫu ZNS lấy chi tiết (listParams) mỗi lần gọi */
const ZNS_TEMPLATE_DETAILS = 20;

/** ZaloApiError → lỗi HTTP 502 có thông điệp tiếng Việt */
function rethrow(e: unknown): never {
  if (e instanceof ZaloApiError) throw new HttpError(502, 'zalo_error', e.message, { code: e.code, zaloMessage: e.rawMessage });
  throw e;
}

export function zaloRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/zalo/status', (c) => c.json(zaloStatus(ctx)));

  r.put('/zalo/config', zValidator('json', zaloConfigSchema, zodHook), (c) => {
    applyZaloConfig(ctx, c.req.valid('json'));
    return c.json(zaloStatus(ctx));
  });

  // ---------- OAuth v4 (PKCE) ----------

  r.get('/zalo/oauth/url', (c) => {
    const oa = effectiveOaSettings(ctx);
    if (!oa.appId) throw badRequest('Chưa nhập App ID của ứng dụng Zalo (Cài đặt > Zalo)');
    const codeVerifier = generateCodeVerifier();
    const state = generateState();
    saveOaSettings(ctx, { oauthState: { state, codeVerifier, createdAt: ctx.now().toISOString() } });
    const body: ZaloOAuthUrl = { url: permissionUrl(oa.appId, oauthRedirectUri(ctx), codeChallenge(codeVerifier), state), state };
    return c.json(body);
  });

  r.get('/zalo/oauth/callback', async (c) => {
    const base = ctx.config.publicBaseUrl.replace(/\/+$/, '');
    const fail = (message: string) => c.redirect(`${base}/cai-dat?zalo=error&message=${encodeURIComponent(message)}`, 302);
    const code = c.req.query('code') ?? '';
    const state = c.req.query('state') ?? '';
    const oaIdFromZalo = c.req.query('oa_id') ?? '';
    const oa = effectiveOaSettings(ctx);
    const pending = ctx.settings.zaloOa().oauthState;
    if (!code) return fail(c.req.query('error_description') || c.req.query('error') || 'Zalo không trả về mã cấp quyền (code)');
    if (!pending) return fail('Không có yêu cầu cấp quyền đang chờ – hãy bấm "Kết nối OA" lại');
    if (!state || state !== pending.state) return fail('Tham số state không khớp (yêu cầu cấp quyền đã cũ hoặc không hợp lệ)');
    if (ctx.now().getTime() - Date.parse(pending.createdAt) > OAUTH_STATE_TTL_MS) {
      saveOaSettings(ctx, { oauthState: null });
      return fail('Yêu cầu cấp quyền đã quá 10 phút – hãy bấm "Kết nối OA" lại');
    }
    if (!oa.appId || !oa.appSecret) return fail('Thiếu App ID hoặc App Secret');
    try {
      const pair = await exchangeCode(ctx.fetch, { appId: oa.appId, secret: oa.appSecret, code, codeVerifier: pending.codeVerifier });
      const expiresAt = new Date(ctx.now().getTime() + Math.max(60, pair.expiresIn - 600) * 1000).toISOString();
      saveOaSettings(ctx, {
        accessToken: pair.accessToken,
        refreshToken: pair.refreshToken,
        expiresAt,
        oaId: oaIdFromZalo || oa.oaId,
        oauthState: null,
      });
      const info = await oaClientFor(ctx).oaInfo();
      if (info) saveOaSettings(ctx, { oaName: info.name || null, oaId: oaIdFromZalo || info.oaId || oa.oaId });
      return c.redirect(`${base}/cai-dat?zalo=connected`, 302);
    } catch (e) {
      return fail(e instanceof Error ? e.message : String(e));
    }
  });

  r.post('/zalo/refresh', async (c) => {
    await ensureAccessToken(ctx, { force: true });
    return c.json(zaloStatus(ctx));
  });

  // ---------- Người quan tâm ----------

  r.post('/zalo/followers/sync', async (c) => {
    try {
      return c.json(await syncFollowers(ctx, { max: toInt(c.req.query('max')) }));
    } catch (e) {
      rethrow(e);
    }
  });

  r.get('/zalo/followers', (c) => c.json(listFollowerRows(ctx.db).map(toZaloFollower)));

  r.put('/zalo/followers/:userId/match', zValidator('json', matchSchema, zodHook), (c) => {
    const userId = c.req.param('userId');
    if (!getFollower(ctx.db, userId)) throw notFound('Người quan tâm');
    const { guardianId } = c.req.valid('json');
    if (guardianId !== null) requireGuardianRow(ctx.db, guardianId);
    const row = ctx.db.transaction((tx) => linkFollowerToGuardian(tx, userId, guardianId, ctx.now().toISOString()));
    const body: ZaloFollower = toZaloFollower(row);
    return c.json(body);
  });

  // ---------- Webhook (công khai) ----------

  r.post('/zalo/webhook', async (c) => {
    const raw = await c.req.text();
    const oa = effectiveOaSettings(ctx);
    if (oa.oaSecretKey) {
      if (!verifySignature(raw, c.req.header('X-ZEvent-Signature'), oa.appId, oa.oaSecretKey)) {
        throw unauthorized('Chữ ký webhook (X-ZEvent-Signature) không hợp lệ');
      }
    }
    let event: unknown;
    try {
      event = JSON.parse(raw);
    } catch {
      throw badRequest('Nội dung webhook không phải JSON');
    }
    try {
      handleEvent(ctx, event);
    } catch (e) {
      // vẫn trả 200 để Zalo không gửi lại / vô hiệu hoá webhook; lỗi đã được ghi log
      console.error('[zalo webhook]', e instanceof Error ? e.message : e);
    }
    return c.json({ ok: true });
  });

  // ---------- ZNS ----------

  r.get('/zalo/zns/templates', async (c) => {
    const client = new ZbsClient({ fetch: ctx.fetch, getToken: () => ensureAccessToken(ctx), onTokenRefresh: () => forceRefreshOrNull(ctx) });
    try {
      const list = await client.listTemplates();
      const out: ZnsTemplateInfo[] = [];
      for (const [i, t] of list.entries()) {
        let params: ZnsTemplateInfo['params'] = [];
        if (i < ZNS_TEMPLATE_DETAILS) {
          try {
            const d = await client.templateInfo(t.templateId);
            params = d.listParams.map((p) => ({ name: p.name, type: p.type || undefined, require: p.require }));
          } catch (e) {
            if (e instanceof ZaloApiError && e.isRateLimit) break;
          }
        }
        out.push({ templateId: t.templateId, templateName: t.templateName, status: t.status, params });
      }
      return c.json(out);
    } catch (e) {
      rethrow(e);
    }
  });

  r.post('/zalo/test-send', zValidator('json', testSendSchema, zodHook), async (c) => {
    const body = c.req.valid('json');
    if (!body.phone && !body.userId) throw badRequest('Cần nhập số điện thoại hoặc Zalo user ID để gửi thử');
    const row = await sendTestMessage(ctx, body);
    const out: ZaloTestSendResult = { status: row.status, channel: row.channel, deepLink: row.deepLink, error: row.error };
    return c.json(out);
  });

  return r;
}
