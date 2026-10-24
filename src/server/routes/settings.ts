import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { passwordUpdateSchema, settingsUpdateSchema } from '../../shared/schemas';
import { DEFAULT_ALERT_THRESHOLDS, DEFAULT_THIDUA, SETTING_KEYS } from '../services/settings';
import { applyZaloConfig, zaloSettingsSnapshot } from '../services/zalo/config';
import { unauthorized, zodHook } from '../lib/errors';
import type { AppSettings } from '../../shared/types';

export function settingsRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  const snapshot = (): AppSettings => ({
    alertThresholds: ctx.settings.alertThresholds(),
    thiDua: ctx.settings.thiDua(),
    zalo: zaloSettingsSnapshot(ctx),
    security: { hasPassword: ctx.auth.requiresPassword(), passwordFromEnv: Boolean(ctx.config.appPassword) },
  });

  r.get('/settings', (c) => c.json(snapshot()));

  r.put('/settings', zValidator('json', settingsUpdateSchema, zodHook), (c) => {
    const body = c.req.valid('json');
    if (body.alertThresholds) ctx.settings.patch(SETTING_KEYS.alertThresholds, DEFAULT_ALERT_THRESHOLDS, body.alertThresholds);
    if (body.thiDua) ctx.settings.patch(SETTING_KEYS.thiDua, DEFAULT_THIDUA, body.thiDua);
    if (body.zalo) applyZaloConfig(ctx, body.zalo);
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
