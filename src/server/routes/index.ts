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

/** Đường dẫn không cần đăng nhập */
const PUBLIC_PATHS = ['/api/health', '/api/auth', '/api/zalo/webhook', '/api/zalo/oauth/callback'];

export function apiRoutes(ctx: AppContext): Hono {
  const api = new Hono();
  api.get('/health', (c) => c.json({ ok: true, time: ctx.now().toISOString() }));
  api.use('*', ctx.auth.middleware(PUBLIC_PATHS));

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
  return api;
}
