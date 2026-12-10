import { Hono } from 'hono';
import type { AppContext } from '../context';
import { authRoutes } from './auth';
import { settingsRoutes } from './settings';
import { classRoutes } from './classes';
import { studentRoutes } from './students';
import { subjectRoutes } from './subjects';
import { scoreRoutes } from './scores';
import { conductRoutes } from './conduct';
import { violationRoutes } from './violations';
import { attendanceRoutes } from './attendance';
import { summaryRoutes } from './summary';
import { alertRoutes } from './alerts';
import { messageRoutes } from './messages';
import { zaloRoutes } from './zalo';
import { seatingRoutes } from './seating';
import { deviceRoutes } from './devices';
import { iotRoutes } from './iot';
import { fundRoutes } from './fund';
import { journalRoutes } from './journal';
import { announcementRoutes } from './announcements';
import { leaveRoutes } from './leave';
import { lessonRoutes } from './lessons';
import { activityRoutes } from './activity';
import { organizationRoutes } from './organization';
import { portalRoutes } from './portal';
import { activityMiddleware } from '../services/activity';

/** Đường dẫn không cần đăng nhập */
const PUBLIC_PATHS = [
  '/api/health',
  '/api/auth',
  '/api/zalo/webhook',
  '/api/zalo/oauth/callback',
  // cổng phụ huynh và thiết bị IoT có cơ chế xác thực riêng
  '/api/portal',
  '/api/iot',
];

export function apiRoutes(ctx: AppContext): Hono {
  const api = new Hono();
  api.get('/health', (c) => c.json({ ok: true, time: ctx.now().toISOString() }));
  api.use('*', ctx.auth.middleware(PUBLIC_PATHS));
  api.use('*', activityMiddleware(ctx));

  api.route('/', authRoutes(ctx));
  api.route('/', settingsRoutes(ctx));
  api.route('/', classRoutes(ctx));
  api.route('/', studentRoutes(ctx));
  api.route('/', subjectRoutes(ctx));
  api.route('/', scoreRoutes(ctx));
  api.route('/', conductRoutes(ctx));
  api.route('/', violationRoutes(ctx));
  api.route('/', attendanceRoutes(ctx));
  api.route('/', summaryRoutes(ctx));
  api.route('/', alertRoutes(ctx));
  api.route('/', messageRoutes(ctx));
  api.route('/', zaloRoutes(ctx));
  api.route('/', seatingRoutes(ctx));
  api.route('/', deviceRoutes(ctx));
  api.route('/', iotRoutes(ctx));
  api.route('/', fundRoutes(ctx));
  api.route('/', journalRoutes(ctx));
  api.route('/', announcementRoutes(ctx));
  api.route('/', leaveRoutes(ctx));
  api.route('/', lessonRoutes(ctx));
  api.route('/', activityRoutes(ctx));
  api.route('/', organizationRoutes(ctx));
  api.route('/', portalRoutes(ctx));
  return api;
}
