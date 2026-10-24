/**
 * Công thức điểm trung bình môn theo TT22/2021 Điều 9 và kết quả môn đánh giá bằng nhận xét.
 */
import type { CommentLevel } from '../shared/types';
import { divideRoundHalfUp1, toTenths } from './rounding';

/** Kết quả tính ĐTBmhk của một môn điểm số. */
export interface SemesterAverageResult {
  /** ĐTBmhk đã làm tròn 1 chữ số thập phân; null khi chưa đủ điểm */
  average: number | null;
  /** đủ số lần đánh giá chưa */
  complete: boolean;
  /** các cột còn thiếu: 'tx1', 'tx3', 'gk', 'ck' */
  missing: string[];
}

/** Kết quả học kì của một môn nhận xét. */
export interface CommentSemesterResult {
  /** Đ/CĐ; null khi chưa đủ số lần đánh giá */
  level: CommentLevel | null;
  complete: boolean;
  missing: string[];
}

/**
 * Quy tắc suy kết quả cả năm cho môn nhận xét:
 * - 'hk2_D' (mặc định, TT22 Điều 9 khoản 1a): cả năm Đ khi học kì II Đ, Chưa đạt khi học kì II CĐ;
 *   kết quả học kì I không ảnh hưởng.
 * - 'both_D': Đ khi cả hai học kì Đ (tuỳ chọn chặt chẽ hơn cho trường có quy định riêng).
 */
export type CommentYearRule = 'both_D' | 'hk2_D';

/**
 * Liệt kê các cột còn thiếu trong một học kì: tx1..tx{txCount}, gk, ck.
 * Mảng tx dài hơn txCount → chỉ xét txCount phần tử đầu; ngắn hơn → các vị trí thiếu là missing.
 */
export function missingColumns<T>(
  tx: ReadonlyArray<T | null | undefined>,
  gk: T | null | undefined,
  ck: T | null | undefined,
  txCount: number,
): string[] {
  const missing: string[] = [];
  const n = Math.max(0, Math.floor(txCount));
  for (let i = 0; i < n; i++) {
    if (tx[i] === null || tx[i] === undefined) missing.push(`tx${i + 1}`);
  }
  if (gk === null || gk === undefined) missing.push('gk');
  if (ck === null || ck === undefined) missing.push('ck');
  return missing;
}

/**
 * ĐTBmhk = (Σ ĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck) / (số ĐĐGtx + 5), làm tròn nửa lên 1 chữ số thập phân.
 * Chỉ tính khi đủ `txCount` điểm thường xuyên, đủ giữa kì và cuối kì.
 */
export function semesterAverage(
  tx: ReadonlyArray<number | null>,
  gk: number | null,
  ck: number | null,
  txCount: number,
): SemesterAverageResult {
  const missing = missingColumns(tx, gk, ck, txCount);
  if (missing.length > 0 || gk === null || ck === null) {
    return { average: null, complete: false, missing };
  }
  const n = Math.max(0, Math.floor(txCount));
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = tx[i];
    if (v === null || v === undefined) return { average: null, complete: false, missing: [`tx${i + 1}`] };
    sum += toTenths(v);
  }
  sum += 2 * toTenths(gk) + 3 * toTenths(ck);
  return { average: divideRoundHalfUp1(sum, n + 5), complete: true, missing: [] };
}

/**
 * ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII) / 3, làm tròn nửa lên 1 chữ số thập phân bằng số học phần mười.
 * Trả null nếu thiếu một trong hai học kì.
 */
export function yearAverage(hk1: number | null, hk2: number | null): number | null {
  if (hk1 === null || hk2 === null) return null;
  return divideRoundHalfUp1(toTenths(hk1) + 2 * toTenths(hk2), 3);
}

/**
 * Kết quả học kì của môn nhận xét: Đ khi đủ số lần đánh giá và tất cả đều Đ; đủ số lần mà có CĐ → CĐ.
 * Thiếu lần đánh giá → level null, complete=false (không tự suy CĐ; tầng trên quyết định).
 */
export function commentSemesterLevel(
  tx: ReadonlyArray<CommentLevel | null>,
  gk: CommentLevel | null,
  ck: CommentLevel | null,
  txCount: number,
): CommentSemesterResult {
  const missing = missingColumns(tx, gk, ck, txCount);
  if (missing.length > 0) return { level: null, complete: false, missing };
  const n = Math.max(0, Math.floor(txCount));
  const all: Array<CommentLevel | null | undefined> = [...tx.slice(0, n), gk, ck];
  const level: CommentLevel = all.every((l) => l === 'D') ? 'D' : 'CD';
  return { level, complete: true, missing: [] };
}

/** Quy tắc mặc định cho môn nhận xét cả năm (TT22 Điều 9 khoản 1a: theo kết quả học kì II). */
export const DEFAULT_COMMENT_YEAR_RULE: CommentYearRule = 'hk2_D';

/**
 * Kết quả cả năm của môn nhận xét (TT22 Điều 9 khoản 1a).
 * Mặc định 'hk2_D': cả năm = kết quả học kì II. Tuỳ chọn 'both_D': Đ khi cả hai học kì Đ.
 * Trả null khi thiếu dữ liệu một trong hai học kì (kể cả với 'hk2_D', để tầng trên biết chưa đủ dữ liệu).
 */
export function commentYearLevel(
  hk1: CommentLevel | null,
  hk2: CommentLevel | null,
  rule: CommentYearRule = DEFAULT_COMMENT_YEAR_RULE,
): CommentLevel | null {
  if (hk1 === null || hk2 === null) return null;
  if (rule === 'hk2_D') return hk2;
  return hk1 === 'D' && hk2 === 'D' ? 'D' : 'CD';
}
