/**
 * Cổng phụ huynh (DESIGN.md mục 9.5).
 *
 * - `/portal-settings` (GET/PUT): cấu hình của GVCN – được bảo vệ bởi middleware đăng nhập GVCN (routes/index.ts).
 * - `/portal/*`: CÔNG KHAI với middleware GVCN, tự xác thực bằng cookie `cn_portal` (PortalAuth):
 *   login/logout không cần cookie; các route còn lại: cổng tắt → 403 `portal_disabled`, không cookie/cookie sai → 401
 *   `portal_unauthorized`, học sinh/phụ huynh không còn → 401.
 */
import { Hono, type MiddlewareHandler } from 'hono';
import { zValidator } from '@hono/zod-validator';
import type { AppContext } from '../context';
import { portalFeedbackSchema, portalLeaveRequestSchema, portalLoginSchema, portalSettingsSchema } from '../../shared/schemas';
import type { PortalSettings } from '../../shared/types';
import { HttpError, zodHook } from '../lib/errors';
import { normalizePhoneVN } from '../lib/util';
import { partialInput } from '../lib/validation';
import { DEFAULT_PORTAL, SETTING_KEYS } from '../services/settings';
import { logActivity } from '../services/activity';
import { PortalAuth } from '../portalAuth';
import {
  buildPortalOverview,
  createPortalFeedback,
  createPortalLeaveRequest,
  findPortalLogin,
  listPortalAnnouncements,
  listPortalLeaveRequests,
  loadPortalPrincipal,
  toPortalSession,
  type PortalPrincipal,
} from '../services/portal';

const portalSettingsUpdateSchema = partialInput(portalSettingsSchema);

const portalDisabled = () => new HttpError(403, 'portal_disabled', 'GVCN chưa bật cổng phụ huynh');
const portalUnauthorized = () => new HttpError(401, 'portal_unauthorized', 'Phụ huynh chưa đăng nhập hoặc phiên đã hết hạn');
const featureDisabled = (what: string) => new HttpError(403, 'portal_feature_disabled', `GVCN chưa bật ${what} trên cổng phụ huynh`);

type PortalEnv = { Variables: { portal: PortalPrincipal } };

export function portalRoutes(ctx: AppContext): Hono {
  const r = new Hono<PortalEnv>();
  const portalAuth = new PortalAuth(ctx.config, ctx.settings);
  const portalSettings = (): PortalSettings => ctx.settings.portal();

  // ---------- Cấu hình (GVCN) ----------

  r.get('/portal-settings', (c) => c.json(portalSettings()));

  r.put('/portal-settings', zValidator('json', portalSettingsUpdateSchema, zodHook), (c) => {
    const body = c.req.valid('json');
    return c.json(ctx.settings.patch<PortalSettings>(SETTING_KEYS.portal, DEFAULT_PORTAL, body));
  });

  // ---------- Đăng nhập / đăng xuất (không cần cookie) ----------

  r.post('/portal/login', zValidator('json', portalLoginSchema, zodHook), (c) => {
    if (!portalAuth.enabled()) throw portalDisabled();
    const { studentCode, phone } = c.req.valid('json');
    const normalized = normalizePhoneVN(phone);
    const key = portalAuth.rateLimitKey(c, normalized || phone);
    if (portalAuth.isBlocked(key)) {
      throw new HttpError(429, 'too_many_attempts', 'Bạn đã nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút');
    }
    const principal = normalized ? findPortalLogin(ctx.db, studentCode, normalized) : undefined;
    if (!principal) {
      portalAuth.recordFailure(key);
      throw new HttpError(401, 'invalid_credentials', 'Mã học sinh hoặc số điện thoại không đúng');
    }
    portalAuth.resetFailures(key);
    portalAuth.issue(c, { studentId: principal.student.id, guardianId: principal.guardian.id });
    logActivity(ctx, {
      actor: 'phu_huynh',
      actorDetail: principal.guardian.name,
      action: 'login',
      entity: 'portal',
      classId: principal.cls.id,
      studentId: principal.student.id,
      summary: `Phụ huynh ${principal.guardian.name} đăng nhập cổng`,
      details: { ip: portalAuth.clientIp(c) },
    });
    return c.json(toPortalSession(principal));
  });

  r.post('/portal/logout', (c) => {
    const id = portalAuth.read(c);
    const principal = id ? loadPortalPrincipal(ctx.db, id) : undefined;
    portalAuth.clear(c);
    if (principal) {
      logActivity(ctx, {
        actor: 'phu_huynh',
        actorDetail: principal.guardian.name,
        action: 'logout',
        entity: 'portal',
        classId: principal.cls.id,
        studentId: principal.student.id,
        summary: `Phụ huynh ${principal.guardian.name} đăng xuất cổng`,
      });
    }
    return c.json({ ok: true });
  });

  // ---------- Middleware cho các route /portal/* còn lại ----------

  const requirePortalSession: MiddlewareHandler<PortalEnv> = async (c, next) => {
    const path = c.req.path;
    if (path.endsWith('/portal/login') || path.endsWith('/portal/logout')) return next();
    if (!portalAuth.enabled()) throw portalDisabled();
    const id = portalAuth.read(c);
    if (!id) throw portalUnauthorized();
    const principal = loadPortalPrincipal(ctx.db, id);
    if (!principal) {
      portalAuth.clear(c);
      throw portalUnauthorized();
    }
    c.set('portal', principal);
    await next();
  };
  r.use('/portal/*', requirePortalSession);

  // ---------- Phiên & dữ liệu ----------

  r.get('/portal/me', (c) => c.json(toPortalSession(c.get('portal'))));

  r.get('/portal/overview', (c) => c.json(buildPortalOverview(ctx, c.get('portal'), portalSettings())));

  r.get('/portal/announcements', (c) => {
    if (!portalSettings().showAnnouncements) return c.json([]);
    return c.json(listPortalAnnouncements(ctx.db, c.get('portal').cls.id, ctx.now().toISOString()));
  });

  r.get('/portal/leave-requests', (c) => c.json(listPortalLeaveRequests(ctx.db, c.get('portal'))));

  // Hai route dưới tự ghi activity_log (có tên phụ huynh) → báo middleware không ghi trùng
  r.post('/portal/leave-requests', zValidator('json', portalLeaveRequestSchema, zodHook), (c) => {
    if (!portalSettings().allowLeaveRequests) throw featureDisabled('gửi đơn xin phép');
    const created = createPortalLeaveRequest(ctx, c.get('portal'), c.req.valid('json'));
    c.set('activityLogged', true);
    return c.json(created, 201);
  });

  r.post('/portal/feedback', zValidator('json', portalFeedbackSchema, zodHook), (c) => {
    if (!portalSettings().allowFeedback) throw featureDisabled('góp ý');
    const created = createPortalFeedback(ctx, c.get('portal'), c.req.valid('json'));
    c.set('activityLogged', true);
    return c.json(created, 201);
  });

  return r as unknown as Hono;
}
