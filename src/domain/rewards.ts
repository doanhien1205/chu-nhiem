/**
 * Khen thưởng danh hiệu cuối năm theo TT22/2021 Điều 15 khoản 1.
 */
import { REWARD_RULES } from '../shared/constants';
import type { Level4, RewardTitle } from '../shared/types';
import { toTenths } from './rounding';

/**
 * Danh hiệu cuối năm:
 * - 'xuat_sac' (Học sinh Xuất sắc): rèn luyện cả năm Tốt, học tập cả năm Tốt và ≥ 6 môn có ĐTBmcn ≥ 9,0.
 * - 'gioi' (Học sinh Giỏi): rèn luyện cả năm Tốt, học tập cả năm Tốt.
 * - null: không đạt danh hiệu hoặc thiếu dữ liệu.
 * `yearScoreValues` = ĐTBmcn các môn điểm số (null = chưa có, không đếm).
 */
export function rewardTitle(
  academicYear: Level4 | null,
  conductYear: Level4 | null,
  yearScoreValues: ReadonlyArray<number | null>,
): RewardTitle | null {
  if (academicYear !== 'T' || conductYear !== 'T') return null;
  const min = toTenths(REWARD_RULES.xuatSac.minAverage);
  const ge9 = yearScoreValues.filter((v): v is number => v !== null && toTenths(v) >= min).length;
  return ge9 >= REWARD_RULES.xuatSac.minSubjects ? 'xuat_sac' : 'gioi';
}

/** Số môn có ĐTBmcn ≥ 9,0 (phục vụ hiển thị). */
export function countGe9(yearScoreValues: ReadonlyArray<number | null>): number {
  const min = toTenths(REWARD_RULES.xuatSac.minAverage);
  return yearScoreValues.filter((v): v is number => v !== null && toTenths(v) >= min).length;
}
