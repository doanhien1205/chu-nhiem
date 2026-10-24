/**
 * Kết quả rèn luyện theo TT22/2021 Điều 8: 4 mức Tốt/Khá/Đạt/Chưa đạt, cả năm suy từ hai học kì;
 * rèn luyện lại trong hè (Điều 13) thay kết quả cả năm nếu cả năm Chưa đạt.
 */
import { LEVEL4_LABEL, LEVEL4_RANK } from '../shared/labels';
import type { Level4, Measure } from '../shared/types';

/**
 * Bảng 16 tổ hợp HK I × HK II → cả năm (TT22 Điều 8 khoản 2, xem DESIGN.md 2.5).
 * Hàng = HK I, cột = HK II.
 */
const CONDUCT_YEAR_TABLE: Record<Level4, Record<Level4, Level4>> = {
  T: { T: 'T', K: 'K', D: 'K', CD: 'CD' },
  K: { T: 'T', K: 'K', D: 'D', CD: 'CD' },
  D: { T: 'K', K: 'K', D: 'D', CD: 'CD' },
  CD: { T: 'K', K: 'D', D: 'D', CD: 'CD' },
};

/** Kết quả rèn luyện cả năm từ hai học kì; null nếu thiếu một học kì. */
export function conductYear(hk1: Level4 | null, hk2: Level4 | null): Level4 | null {
  if (hk1 === null || hk2 === null) return null;
  return CONDUCT_YEAR_TABLE[hk1][hk2];
}

/**
 * Kết quả rèn luyện cuối cùng: nếu cả năm Chưa đạt và đã có kết quả rèn luyện lại trong hè thì lấy kết quả hè
 * (theo quy định chỉ là Đạt/Chưa đạt; nếu nhập mức khác vẫn trả về như nhập); ngược lại trả kết quả cả năm.
 */
export function conductFinal(year: Level4 | null, summer: Level4 | null): Level4 | null {
  if (year === 'CD' && summer !== null) return summer;
  return year;
}

/** Số liệu đầu vào cho gợi ý mức rèn luyện. */
export interface ConductStats {
  /** số vi phạm trong kì */
  violations: number;
  /** tổng điểm trừ thi đua trong kì */
  violationPoints: number;
  /** số vi phạm mức độ 3 (nặng) */
  severeViolations: number;
  /** số lần được khen thưởng/tuyên dương */
  commendations: number;
  /** số buổi nghỉ không phép (chỉ dùng để nêu trong lý do) */
  unexcusedAbsences: number;
  /** các biện pháp kỷ luật đã áp dụng trong kì */
  measures: Measure[];
}

/** Ngưỡng điểm của gợi ý mức rèn luyện (heuristic, có thể đổi). */
export const CONDUCT_SUGGEST_THRESHOLDS = { tot: 90, kha: 75, dat: 50, commendationBonus: 2 } as const;

/**
 * GỢI Ý mức rèn luyện từ số liệu vi phạm/khen thưởng – đây là heuristic để GVCN tham khảo,
 * KHÔNG phải quy định của TT22 (Điều 8 giao GVCN nhận xét, đánh giá theo yêu cầu cần đạt về phẩm chất, năng lực).
 *
 * Điểm = basePoints − violationPoints + commendations × 2.
 * - Tốt: điểm ≥ 90, không có vi phạm nặng, không bị yêu cầu viết bản tự kiểm điểm.
 * - Khá: điểm ≥ 75 và ≤ 1 vi phạm nặng.
 * - Đạt: điểm ≥ 50.
 * - Chưa đạt: còn lại.
 */
export function suggestConduct(stats: ConductStats, basePoints = 100): { level: Level4; reason: string } {
  const TH = CONDUCT_SUGGEST_THRESHOLDS;
  const bonus = stats.commendations * TH.commendationBonus;
  const points = basePoints - stats.violationPoints + bonus;
  const hasSelfReview = stats.measures.includes('tu_kiem_diem');

  let level: Level4;
  if (points >= TH.tot && stats.severeViolations === 0 && !hasSelfReview) level = 'T';
  else if (points >= TH.kha && stats.severeViolations <= 1) level = 'K';
  else if (points >= TH.dat) level = 'D';
  else level = 'CD';

  const parts: string[] = [
    `Điểm rèn luyện ước tính ${points} (${basePoints} − ${stats.violationPoints} + ${stats.commendations}×${TH.commendationBonus})`,
    `${stats.violations} vi phạm` + (stats.severeViolations > 0 ? ` (${stats.severeViolations} vi phạm nặng)` : ', không vi phạm nặng'),
  ];
  if (hasSelfReview) parts.push('đã bị yêu cầu viết bản tự kiểm điểm');
  if (stats.unexcusedAbsences > 0) parts.push(`nghỉ không phép ${stats.unexcusedAbsences} buổi`);
  const reason = `${parts.join('; ')} → gợi ý mức ${LEVEL4_LABEL[level]}. GVCN quyết định mức cuối cùng.`;
  return { level, reason };
}

/** So sánh hai mức: a ≥ b (theo thứ hạng Tốt > Khá > Đạt > Chưa đạt). */
export function levelAtLeast(a: Level4, b: Level4): boolean {
  return LEVEL4_RANK[a] >= LEVEL4_RANK[b];
}
