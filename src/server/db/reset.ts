/**
 * Xoá file CSDL (kèm -wal/-shm) rồi tạo lại dữ liệu mẫu:
 *   npm run db:reset [-- --yes] [--hk2] [--seed=N] [--today=YYYY-MM-DD] [--students=N]
 * Hỏi xác nhận khi chạy trong terminal (TTY); `--yes`/`-y` bỏ qua xác nhận.
 */
import 'dotenv/config';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { openDatabase } from './client';
import { describeSeedResult, parseCliArgs, seedDatabase, seedOptionsFromArgs } from './seed-data';

async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(question);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  const dbPath = process.env.DATABASE_PATH ?? 'data/chu-nhiem.db';
  if (dbPath === ':memory:') {
    console.error('DATABASE_PATH=:memory: không có file để xoá.');
    process.exitCode = 1;
    return;
  }
  const abs = resolve(dbPath);
  const yes = args.flags.has('--yes') || args.flags.has('-y');
  if (!yes && process.stdin.isTTY) {
    const ok = await confirm(`Xoá TOÀN BỘ dữ liệu tại ${abs} và tạo lại dữ liệu mẫu? (y/N) `);
    if (!ok) {
      console.log('Đã huỷ.');
      return;
    }
  }

  let removed = 0;
  for (const f of [abs, `${abs}-wal`, `${abs}-shm`, `${abs}-journal`]) {
    if (existsSync(f)) {
      rmSync(f);
      removed++;
    }
  }
  console.log(removed ? `Đã xoá ${removed} file CSDL cũ (${abs}).` : `Chưa có CSDL tại ${abs}, tạo mới.`);

  const { db, sqlite } = openDatabase(abs);
  try {
    const result = seedDatabase(db, seedOptionsFromArgs(args));
    console.log(describeSeedResult(result));
  } finally {
    sqlite.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
