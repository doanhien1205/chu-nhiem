import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { loginSchema } from '../../shared/schemas';
import type { AuthStatus } from '../../shared/types';
import { unauthorized, zodHook } from '../lib/errors';

export function authRoutes(ctx: AppContext): Hono {
  const r = new Hono();

  r.get('/auth/status', (c) => {
    const body: AuthStatus = {
      requiresPassword: ctx.auth.requiresPassword(),
      authenticated: ctx.auth.isAuthenticated(c),
    };
    return c.json(body);
  });

  r.post('/auth/login', zValidator('json', loginSchema, zodHook), (c) => {
    const { password } = c.req.valid('json');
    if (!ctx.auth.verifyPassword(password)) throw unauthorized('Mật khẩu không đúng');
    ctx.auth.login(c);
    return c.json({ ok: true });
  });

  r.post('/auth/logout', (c) => {
    ctx.auth.logout(c);
    return c.json({ ok: true });
  });

  return r;
}
