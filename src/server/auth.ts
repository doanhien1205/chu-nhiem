import { createHmac, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppConfig } from './config';
import type { SettingsService } from './services/settings';
import { unauthorized } from './lib/errors';

const COOKIE = 'cn_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 ngày

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export class AuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly settings: SettingsService,
  ) {}

  /** Có yêu cầu mật khẩu không (env hoặc đã đặt trong Cài đặt) */
  requiresPassword(): boolean {
    return Boolean(this.config.appPassword) || Boolean(this.settings.security().passwordHash);
  }

  verifyPassword(password: string): boolean {
    if (this.config.appPassword) {
      const a = Buffer.from(password);
      const b = Buffer.from(this.config.appPassword);
      return a.length === b.length && timingSafeEqual(a, b);
    }
    const hash = this.settings.security().passwordHash;
    if (!hash) return true;
    return bcrypt.compareSync(password, hash);
  }

  setPassword(next: string): void {
    this.settings.set('app.security', { passwordHash: next ? bcrypt.hashSync(next, 10) : null });
  }

  private token(): string {
    const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
    const payload = `v1.${exp}`;
    return `${payload}.${sign(payload, this.config.sessionSecret)}`;
  }

  private valid(token: string | undefined): boolean {
    if (!token) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const [v, exp, sig] = parts as [string, string, string];
    const payload = `${v}.${exp}`;
    const expected = sign(payload, this.config.sessionSecret);
    if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return false;
    return Number(exp) > Math.floor(Date.now() / 1000);
  }

  isAuthenticated(c: Context): boolean {
    if (!this.requiresPassword()) return true;
    return this.valid(getCookie(c, COOKIE));
  }

  login(c: Context): void {
    setCookie(c, COOKIE, this.token(), {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: MAX_AGE,
      secure: this.config.publicBaseUrl.startsWith('https://'),
    });
  }

  logout(c: Context): void {
    deleteCookie(c, COOKIE, { path: '/' });
  }

  /** Middleware bảo vệ /api/* trừ các đường dẫn công khai */
  middleware(publicPaths: string[]): MiddlewareHandler {
    return async (c, next) => {
      const path = c.req.path;
      if (publicPaths.some((p) => path === p || path.startsWith(p + '/'))) return next();
      if (!this.isAuthenticated(c)) throw unauthorized();
      return next();
    };
  }
}
