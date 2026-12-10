import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openDatabase } from './db/client';
import { loadConfig, type AppConfig } from './config';
import { SettingsService } from './services/settings';
import { AuthService } from './auth';
import { errorHandler } from './lib/errors';
import type { AppContext } from './context';
import { apiRoutes } from './routes';

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
  /** đường dẫn DB; ':memory:' cho test */
  databasePath?: string;
  now?: () => Date;
  quiet?: boolean;
  /** fetch giả lập cho test các dịch vụ ngoài */
  fetch?: typeof globalThis.fetch;
}

export function createApp(opts: CreateAppOptions = {}): { app: Hono; ctx: AppContext } {
  const config: AppConfig = { ...loadConfig(), ...opts.config };
  const { db, sqlite } = openDatabase(opts.databasePath ?? config.databasePath);
  const settings = new SettingsService(db);
  const auth = new AuthService(config, settings);
  const ctx: AppContext = {
    db,
    sqlite,
    config,
    settings,
    auth,
    now: opts.now ?? (() => new Date()),
    fetch: opts.fetch ?? ((input, init) => globalThis.fetch(input, init)),
  };

  const app = new Hono();
  if (!opts.quiet && config.nodeEnv !== 'test') app.use(logger());
  app.onError(errorHandler);
  app.notFound((c) =>
    c.req.path.startsWith('/api/')
      ? c.json({ error: { code: 'not_found', message: 'Không tìm thấy đường dẫn' } }, 404)
      : c.text('Not found', 404),
  );

  app.route('/api', apiRoutes(ctx));

  // Production: phục vụ client đã build (dist/client) + SPA fallback
  const clientDir = resolve(process.cwd(), 'dist/client');
  if (existsSync(clientDir)) {
    app.use('/*', serveStatic({ root: 'dist/client' }));
    const indexHtml = readFileSync(resolve(clientDir, 'index.html'), 'utf8');
    app.get('*', (c) => (c.req.path.startsWith('/api/') ? c.notFound() : c.html(indexHtml)));
  }

  return { app, ctx };
}
