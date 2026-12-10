/**
 * Gợi ý biện pháp kỷ luật học sinh THCS theo Thông tư 19/2025/TT-BGDĐT (hiệu lực 31/10/2025).
 * Mức độ vi phạm (Điều 12 khoản 2): mức độ 1 = tác hại đến bản thân ('nhe'); mức độ 2 = ảnh hưởng tiêu cực
 * trong nhóm/lớp ('vua'); mức độ 3 = ảnh hưởng tiêu cực trong nhà trường ('nang').
 * Đây là GỢI Ý để GVCN tham khảo; GVCN/nhà trường quyết định biện pháp cuối cùng.
 */
import { addDays } from '../shared/dates';
import { MEASURE_LABEL, SEVERITY_SHORT_LABEL } from '../shared/labels';
import type { Measure, Severity } from '../shared/types';

/** Thứ bậc biện pháp: nhắc nhở 1 < phê bình 2 < yêu cầu viết bản tự kiểm điểm 3; 'khac' = 0 (không tính leo thang). */
export const MEASURE_RANK: Record<Measure, number> = { khac: 0, nhac_nho: 1, phe_binh: 2, tu_kiem_diem: 3 };

/** Mức độ vi phạm theo số (1, 2, 3). */
export const SEVERITY_DEGREE: Record<Severity, 1 | 2 | 3> = { nhe: 1, vua: 2, nang: 3 };

export interface PriorMeasure {
  measure: Measure | null;
  /** YYYY-MM-DD */
  date: string;
  severity: Severity;
}

export interface SuggestMeasureArgs {
  severity: Severity;
  /** các vi phạm/biện pháp trước đó của học sinh */
  priorMeasures: ReadonlyArray<PriorMeasure>;
  /** ngày vi phạm đang xét (YYYY-MM-DD) */
  date: string;
  /** cửa sổ xét biện pháp trước đó (mặc định 365 ngày ≈ trong năm học; TT19 không quy định thời hiệu) */
  windowDays?: number;
}

export interface SuggestMeasureResult {
  measure: Measure;
  reason: string;
  legalBasis: string;
}

const LEGAL: Record<Exclude<Measure, 'khac'>, string> = {
  nhac_nho: 'TT19/2025 Điều 15 khoản 1',
  phe_binh: 'TT19/2025 Điều 15 khoản 2',
  tu_kiem_diem: 'TT19/2025 Điều 15 khoản 3',
};

/**
 * Gợi ý biện pháp kỷ luật (Điều 13, 15 TT19/2025):
 * - Nhắc nhở: vi phạm mức độ 1.
 * - Phê bình: đã bị nhắc nhở mà tiếp tục vi phạm mức độ 1; hoặc vi phạm mức độ 2.
 * - Yêu cầu viết bản tự kiểm điểm: đã bị phê bình mà tiếp tục vi phạm mức độ 2; hoặc vi phạm mức độ 3.
 * Chỉ xét các biện pháp trước đó có ngày trước `date` và trong `windowDays` ngày gần nhất.
 */
export function suggestMeasure(args: SuggestMeasureArgs): SuggestMeasureResult {
  const windowDays = args.windowDays ?? 365;
  const from = addDays(args.date, -windowDays);
  const priors = args.priorMeasures.filter(
    (p) => p.measure !== null && p.measure !== 'khac' && p.date < args.date && p.date >= from,
  );
  const maxPriorRank = priors.reduce((m, p) => Math.max(m, p.measure ? MEASURE_RANK[p.measure] : 0), 0);
  const degree = SEVERITY_DEGREE[args.severity];
  const degreeLabel = SEVERITY_SHORT_LABEL[args.severity].toLowerCase();

  let measure: Exclude<Measure, 'khac'>;
  let why: string;
  if (degree === 3) {
    measure = 'tu_kiem_diem';
    why = `Vi phạm ${degreeLabel} (ảnh hưởng tiêu cực trong nhà trường)`;
  } else if (degree === 2) {
    if (maxPriorRank >= MEASURE_RANK.phe_binh) {
      measure = 'tu_kiem_diem';
      why = `Đã bị phê bình trong ${windowDays} ngày gần đây mà tiếp tục vi phạm ${degreeLabel}`;
    } else {
      measure = 'phe_binh';
      why = `Vi phạm ${degreeLabel} (ảnh hưởng tiêu cực trong nhóm, lớp)`;
    }
  } else if (maxPriorRank >= MEASURE_RANK.nhac_nho) {
    measure = 'phe_binh';
    why = `Đã bị nhắc nhở trong ${windowDays} ngày gần đây mà tiếp tục vi phạm ${degreeLabel}`;
  } else {
    measure = 'nhac_nho';
    why = `Vi phạm ${degreeLabel} (tác hại đến bản thân), chưa bị kỷ luật trước đó`;
  }

  const legalBasis = LEGAL[measure];
  return {
    measure,
    reason: `${why} → ${MEASURE_LABEL[measure]} (${legalBasis}). Đây là gợi ý; GVCN quyết định.`,
    legalBasis,
  };
}
