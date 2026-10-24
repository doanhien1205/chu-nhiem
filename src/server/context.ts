import type Database from 'better-sqlite3';
import type { Db } from './db/client';
import type { AppConfig } from './config';
import type { SettingsService } from './services/settings';
import type { AuthService } from './auth';

/** Ngữ cảnh dùng chung cho mọi route/service (được tạo trong createApp) */
export interface AppContext {
  db: Db;
  sqlite: Database.Database;
  config: AppConfig;
  settings: SettingsService;
  auth: AuthService;
  /** Hàm "bây giờ" – override trong test */
  now: () => Date;
  /** fetch dùng cho các dịch vụ ngoài (Zalo) – override trong test */
  fetch: typeof globalThis.fetch;
}
