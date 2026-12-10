import type { DbOrTx } from '../../lib/db';
import { seedSeating } from './seating';
import { seedDevices } from './devices';
import { seedFund } from './fund';
import { seedJournal } from './journal';
import { seedActivity } from './activity';

/** Ngữ cảnh chung cho các module seed mở rộng (chạy trong cùng transaction với seed chính) */
export interface SeedExtContext {
  classId: number;
  /** ngày "hôm nay" của dữ liệu mẫu */
  today: string;
  seed: number;
  teacherName: string;
}

export type SeedExtension = (db: DbOrTx, ctx: SeedExtContext) => void;

/** Thứ tự chạy các module mở rộng */
const EXTENSIONS: SeedExtension[] = [seedSeating, seedDevices, seedFund, seedJournal, seedActivity];

export function runSeedExtensions(db: DbOrTx, ctx: SeedExtContext): void {
  for (const ext of EXTENSIONS) ext(db, ctx);
}
