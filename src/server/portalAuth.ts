/**
 * Xác thực cổng phụ huynh (`/api/portal/*`): cookie `cn_portal` ký HMAC + giới hạn số lần đăng nhập sai.
 *
 * - Cookie: payload `v1.<studentId>.<guardianId>.<exp>` + chữ ký HMAC-SHA256 (sessionSecret), httpOnly, SameSite Lax, 7 ngày.
 * - Giới hạn đăng nhập: tối đa 5 lần sai trong 15 phút theo khoá `${ip}|${phone}` (lưu trong bộ nhớ của tiến trình).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppConfig } from './config';
import type { SettingsService } from './services/settings';

export const PORTAL_COOKIE = 'cn_portal';
/** 7 ngày */
export const PORTAL_MAX_AGE = 60 * 60 * 24 * 7;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Danh tính trong cookie: học sinh + phụ huynh đã đăng nhập */
export interface PortalIdentity {
  studentId: number;
  guardianId: number;
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export class PortalAuth {
  /** khoá `${ip}|${phone}` → các mốc thời gian (ms) đăng nhập sai trong cửa sổ */
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly config: AppConfig,
    private readonly settings: SettingsService,
  ) {}

  /** GVCN đã bật cổng phụ huynh chưa */
  enabled(): boolean {
    return this.settings.portal().enabled;
  }

  // ---------- Cookie ----------

  private token(id: PortalIdentity, nowSec: number): string {
    const exp = nowSec + PORTAL_MAX_AGE;
    const payload = `v1.${id.studentId}.${id.guardianId}.${exp}`;
    return `${payload}.${sign(payload, this.config.sessionSecret)}`;
  }

  /** Giải mã + kiểm tra chữ ký/hạn; sai → null */
  parse(token: string | undefined, nowSec = Math.floor(Date.now() / 1000)): PortalIdentity | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 5) return null;
    const [v, studentId, guardianId, exp, sig] = parts as [string, string, string, string, string];
    if (v !== 'v1') return null;
    const payload = `${v}.${studentId}.${guardianId}.${exp}`;
    if (!safeEqual(sign(payload, this.config.sessionSecret), sig)) return null;
    if (!(Number(exp) > nowSec)) return null;
    const s = Number(studentId);
    const g = Number(guardianId);
    if (!Number.isInteger(s) || s <= 0 || !Number.isInteger(g) || g <= 0) return null;
    return { studentId: s, guardianId: g };
  }

  /** Cấp cookie phiên phụ huynh */
  issue(c: Context, id: PortalIdentity): void {
    setCookie(c, PORTAL_COOKIE, this.token(id, Math.floor(Date.now() / 1000)), {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: PORTAL_MAX_AGE,
      secure: this.config.publicBaseUrl.startsWith('https://'),
    });
  }

  /** Đọc danh tính từ cookie; không có/không hợp lệ → null */
  read(c: Context): PortalIdentity | null {
    return this.parse(getCookie(c, PORTAL_COOKIE));
  }

  clear(c: Context): void {
    deleteCookie(c, PORTAL_COOKIE, { path: '/' });
  }

  // ---------- Giới hạn đăng nhập sai ----------

  /** IP của client: `x-forwarded-for` (phần tử đầu) hoặc 'local' */
  clientIp(c: Context): string {
    const fwd = c.req.header('x-forwarded-for') ?? '';
    const first = fwd.split(',')[0]?.trim() ?? '';
    return first || 'local';
  }

  rateLimitKey(c: Context, phone: string): string {
    return `${this.clientIp(c)}|${phone}`;
  }

  private recent(key: string, nowMs: number): number[] {
    const list = (this.failures.get(key) ?? []).filter((t) => nowMs - t < LOGIN_WINDOW_MS);
    if (list.length === 0) this.failures.delete(key);
    else this.failures.set(key, list);
    return list;
  }

  /** Đã sai quá số lần cho phép trong cửa sổ chưa */
  isBlocked(key: string, nowMs = Date.now()): boolean {
    return this.recent(key, nowMs).length >= LOGIN_MAX_FAILURES;
  }

  recordFailure(key: string, nowMs = Date.now()): void {
    // tránh phình bộ nhớ: dọn toàn bộ khi có quá nhiều khoá
    if (this.failures.size > 5000) {
      for (const k of [...this.failures.keys()]) this.recent(k, nowMs);
    }
    const list = this.recent(key, nowMs);
    list.push(nowMs);
    this.failures.set(key, list);
  }

  resetFailures(key: string): void {
    this.failures.delete(key);
  }
}
