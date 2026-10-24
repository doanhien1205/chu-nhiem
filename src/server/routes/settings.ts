import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { passwordUpdateSchema, settingsUpdateSchema } from '../../shared/schemas';
import { DEFAULT_ALERT_THRESHOLDS, DEFAULT_THIDUA, SETTING_KEYS } from '../services/settings';
import { unauthorized, zodHook } from '../lib/errors';
import type { AppSettings } from '../../shared/types';

export function settingsRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  const snapshot = (): AppSettings => {
    const oa = ctx.settings.zaloOa();
    return {
      alertThresholds: ctx.settings.alertThresholds(),
      thiDua: ctx.settings.thiDua(),
      zalo: {
        provider: ctx.settings.zaloProvider(),
        oa: {
          appId: oa.appId,
          oaId: oa.oaId,
          hasAppSecret: Boolean(oa.appSecret),
          hasAccessToken: Boolean(oa.accessToken),
          hasRefreshToken: Boolean(oa.refreshToken),
          expiresAt: oa.expiresAt,
          oaName: oa.oaName,
        },
        zns: ctx.settings.zaloZns(),
      },
      security: { hasPassword: ctx.auth.requiresPassword(), passwordFromEnv: Boolean(ctx.config.appPassword) },
    };
  };

  r.get('/settings', (c) => c.json(snapshot()));

  r.put('/settings', zValidator('json', settingsUpdateSchema, zodHook), (c) => {
    const body = c.req.valid('json');
    if (body.alertThresholds) ctx.settings.patch(SETTING_KEYS.alertThresholds, DEFAULT_ALERT_THRESHOLDS, body.alertThresholds);
    if (body.thiDua) ctx.settings.patch(SETTING_KEYS.thiDua, DEFAULT_THIDUA, body.thiDua);
    if (body.zalo) {
      if (body.zalo.provider) ctx.settings.set(SETTING_KEYS.zaloProvider, body.zalo.provider);
      if (body.zalo.oa) {
        const cur = ctx.settings.zaloOa();
        const next = { ...cur };
        for (const k of ['appId', 'appSecret', 'oaId', 'accessToken', 'refreshToken'] as const) {
          const v = body.zalo.oa[k];
          if (v !== undefined) next[k] = v;
        }
        if (body.zalo.oa.accessToken !== undefined && body.zalo.oa.accessToken !== cur.accessToken) {
          // token nhập tay: không biết hạn → coi như còn ~24h
          next.expiresAt = body.zalo.oa.accessToken ? new Date(ctx.now().getTime() + 24 * 3600 * 1000).toISOString() : null;
        }
        ctx.settings.set(SETTING_KEYS.zaloOa, next);
      }
      if (body.zalo.zns) ctx.settings.patch(SETTING_KEYS.zaloZns, { enabled: false }, body.zalo.zns);
    }
    return c.json(snapshot());
  });

  r.put('/settings/password', zValidator('json', passwordUpdateSchema, zodHook), (c) => {
    const { current, next } = c.req.valid('json');
    if (ctx.config.appPassword) throw unauthorized('Mật khẩu đang được đặt bằng biến môi trường APP_PASSWORD');
    if (ctx.auth.requiresPassword() && !ctx.auth.verifyPassword(current ?? '')) throw unauthorized('Mật khẩu hiện tại không đúng');
    ctx.auth.setPassword(next);
    if (next) ctx.auth.login(c);
    return c.json({ ok: true, requiresPassword: ctx.auth.requiresPassword() });
  });

  return r;
}
