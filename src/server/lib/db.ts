import type Database from 'better-sqlite3';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from '../db/schema';

/**
 * `Db` hoặc transaction của drizzle (better-sqlite3, API đồng bộ).
 * Dùng cho các service có thể được gọi cả bên trong lẫn bên ngoài `db.transaction(tx => ...)`.
 */
export type DbOrTx = BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>;
