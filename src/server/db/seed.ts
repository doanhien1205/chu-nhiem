/**
 * Nạp dữ liệu mẫu: `npm run db:seed [-- --hk2] [--force] [--seed=N] [--today=YYYY-MM-DD] [--students=N]`
 *   --hk2        điền cả điểm HK2 + xếp loại rèn luyện HK1/HK2 (demo tổng kết năm)
 *   --force      xoá lớp mẫu cùng tên + năm học (nếu có) rồi tạo lại
 *   --seed=N     hạt sinh dữ liệu (mặc định cố định → dữ liệu tái lập được)
 *   --today=...  ngày "hôm nay" của bộ dữ liệu (mặc định 2026-10-24)
 *   --students=N số học sinh (mặc định 36)
 */
import 'dotenv/config';
import { openDatabase } from './client';
import { DEFAULT_SEED_OPTIONS, describeSeedResult, parseCliArgs, removeClassData, seedDatabase, seedOptionsFromArgs } from './seed-data';

const HELP = `Cách dùng: npm run db:seed -- [--hk2] [--force] [--seed=N] [--today=YYYY-MM-DD] [--students=N]
  --hk2        điền cả điểm HK2 + rèn luyện HK1/HK2
  --force      xoá lớp mẫu cùng tên + năm học rồi tạo lại
  --seed=N     hạt PRNG (mặc định ${DEFAULT_SEED_OPTIONS.seed})
  --today=...  ngày "hôm nay" của dữ liệu (mặc định ${DEFAULT_SEED_OPTIONS.today})
  --students=N số học sinh (mặc định ${DEFAULT_SEED_OPTIONS.studentCount})`;

function main(): void {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.flags.has('--help') || args.flags.has('-h')) {
    console.log(HELP);
    return;
  }
  const dbPath = process.env.DATABASE_PATH ?? 'data/chu-nhiem.db';
  const { db, sqlite } = openDatabase(dbPath);
  try {
    if (args.flags.has('--force')) {
      const removed = removeClassData(db, DEFAULT_SEED_OPTIONS.className, DEFAULT_SEED_OPTIONS.schoolYear);
      if (removed) console.log(`Đã xoá lớp ${DEFAULT_SEED_OPTIONS.className} năm học ${DEFAULT_SEED_OPTIONS.schoolYear} cũ (--force).`);
    }
    const result = seedDatabase(db, seedOptionsFromArgs(args));
    console.log(`CSDL: ${dbPath}`);
    console.log(describeSeedResult(result));
  } finally {
    sqlite.close();
  }
}

main();
