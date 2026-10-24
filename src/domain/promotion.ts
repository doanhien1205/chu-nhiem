/**
 * Xét lên lớp / kiểm tra lại / rèn luyện trong hè / ở lại lớp theo TT22/2021 Điều 12–14
 * (kể cả sửa đổi bởi TT89/2026, hiệu lực 01/12/2026).
 */
import { MAX_ABSENCES_PER_YEAR, RETEST_THRESHOLD } from '../shared/constants';
import { LEVEL4_LABEL, LEVEL4_RANK } from '../shared/labels';
import type { CommentLevel, Level4, PromotionResult, PromotionStatus, SubjectKind } from '../shared/types';
import { toTenths } from './rounding';
import { formatValue } from './util';

/** Kết quả cả năm của một môn dùng để xét kiểm tra lại. */
export interface PromotionSubjectInput {
  subjectId: number;
  name: string;
  kind: SubjectKind;
  /** kết quả cả năm hiện tại (đã thay bằng kiểm tra lại nếu có) */
  value: number | CommentLevel | null;
  /** kết quả cả năm trước kiểm tra lại (dùng để xác định môn thuộc diện) */
  yearBeforeRetest: number | CommentLevel | null;
  /** kết quả kiểm tra lại; null = chưa có */
  retest: number | CommentLevel | null;
}

export interface PromotionArgs {
  /** mức học tập cả năm (đã tính lại với điểm kiểm tra lại nếu có) */
  academicYear: Level4 | null;
  /** mức rèn luyện cả năm sau khi rèn luyện lại trong hè (conductFinal) */
  conductFinal: Level4 | null;
  /** kết quả rèn luyện lại trong hè; null = chưa có (dùng để phân biệt "phải rèn luyện hè" và "đã rèn luyện vẫn CĐ") */
  conductSummer?: Level4 | null;
  /** tổng số buổi nghỉ cả năm (có phép + không phép) */
  absences: number;
  yearSubjects: ReadonlyArray<PromotionSubjectInput>;
  /** giới hạn buổi nghỉ (mặc định 45) */
  absenceLimit?: number;
}

/** Môn thuộc diện kiểm tra lại: môn điểm số có ĐTBmcn (trước kiểm tra lại) < 5,0 hoặc môn nhận xét CĐ. */
export function isRetestEligible(s: Pick<PromotionSubjectInput, 'kind' | 'yearBeforeRetest'>): boolean {
  const v = s.yearBeforeRetest;
  if (v === null) return false;
  if (s.kind === 'score') return typeof v === 'number' && toTenths(v) < toTenths(RETEST_THRESHOLD);
  return v === 'CD';
}

/**
 * Xét kết quả cuối năm:
 * - Nghỉ > absenceLimit (45) buổi → 'o_lai_lop'.
 * - Thiếu mức học tập hoặc rèn luyện → 'chua_du_du_lieu'.
 * - Học tập ≥ Đạt và rèn luyện ≥ Đạt → 'len_lop'.
 * - Rèn luyện CĐ: nếu đã có kết quả rèn luyện hè (conductSummer) mà vẫn CĐ → 'o_lai_lop';
 *   chưa có → 'ren_luyen_he' (hoặc 'kiem_tra_lai_va_ren_luyen_he' khi học tập cũng CĐ).
 * - Học tập CĐ và rèn luyện ≥ Đạt (kể cả sau hè): môn thuộc diện = nhận xét CĐ hoặc ĐTBmcn < 5,0 (theo
 *   yearBeforeRetest). Nếu mọi môn thuộc diện đã có kết quả kiểm tra lại mà mức cả năm (tính lại) vẫn CĐ
 *   → 'o_lai_lop'; còn môn chưa có kết quả → 'kiem_tra_lai'.
 * `retestSubjects` liệt kê môn thuộc diện kèm giá trị hiện tại (sau kiểm tra lại nếu có).
 */
export function evaluatePromotion(args: PromotionArgs): PromotionResult {
  const absenceLimit = args.absenceLimit ?? MAX_ABSENCES_PER_YEAR;
  const absences = args.absences;
  const reasons: string[] = [];
  const eligible = args.yearSubjects.filter(isRetestEligible);
  const retestSubjects = eligible.map((s) => ({ subjectId: s.subjectId, name: s.name, value: s.value }));
  const pending = eligible.filter((s) => s.retest === null);
  const summerDone = args.conductSummer !== undefined && args.conductSummer !== null;

  const done = (status: PromotionStatus): PromotionResult => ({ status, absences, absenceLimit, retestSubjects, reasons });

  if (absences > absenceLimit) {
    reasons.push(`Nghỉ học ${absences} buổi, vượt quá ${absenceLimit} buổi/năm học → không được lên lớp.`);
    return done('o_lai_lop');
  }
  reasons.push(`Nghỉ học ${absences}/${absenceLimit} buổi.`);

  const acad = args.academicYear;
  const cond = args.conductFinal;
  if (acad === null || cond === null) {
    if (acad === null) reasons.push('Chưa có mức kết quả học tập cả năm.');
    if (cond === null) reasons.push('Chưa có mức kết quả rèn luyện cả năm.');
    return done('chua_du_du_lieu');
  }
  reasons.push(`Học tập cả năm: ${LEVEL4_LABEL[acad]}; rèn luyện cả năm: ${LEVEL4_LABEL[cond]}` + (summerDone ? ' (sau rèn luyện hè)' : '') + '.');

  const acadOk = LEVEL4_RANK[acad] >= LEVEL4_RANK['D'];
  const condOk = LEVEL4_RANK[cond] >= LEVEL4_RANK['D'];

  if (acadOk && condOk) {
    reasons.push('Đủ điều kiện lên lớp.');
    return done('len_lop');
  }

  if (!condOk && summerDone) {
    reasons.push('Đã rèn luyện trong hè nhưng kết quả rèn luyện vẫn Chưa đạt → không được lên lớp.');
    return done('o_lai_lop');
  }

  if (!acadOk) {
    if (eligible.length === 0) {
      reasons.push('Học tập Chưa đạt nhưng không xác định được môn kiểm tra lại (kiểm tra cấu hình môn học).');
    } else {
      const list = eligible
        .map((s) => `${s.name} ${formatValue(s.yearBeforeRetest)}` + (s.retest !== null ? ` → kiểm tra lại ${formatValue(s.retest)}` : ''))
        .join('; ');
      reasons.push(`Môn thuộc diện kiểm tra lại: ${list}.`);
    }
  }

  if (!acadOk && !condOk) {
    reasons.push('Học tập Chưa đạt và rèn luyện Chưa đạt → kiểm tra lại các môn và rèn luyện trong hè.');
    return done('kiem_tra_lai_va_ren_luyen_he');
  }

  if (!acadOk) {
    if (eligible.length > 0 && pending.length === 0) {
      reasons.push('Đã có kết quả kiểm tra lại cho tất cả môn thuộc diện nhưng mức học tập cả năm vẫn Chưa đạt → không được lên lớp.');
      return done('o_lai_lop');
    }
    if (pending.length > 0) {
      reasons.push(`Còn ${pending.length} môn chưa có kết quả kiểm tra lại: ${pending.map((s) => s.name).join(', ')}.`);
    }
    return done('kiem_tra_lai');
  }

  reasons.push('Rèn luyện Chưa đạt → rèn luyện trong hè, GVCN đánh giá lại.');
  return done('ren_luyen_he');
}
