import { describe, expect, it } from 'vitest';
import { type PromotionSubjectInput, evaluatePromotion, isRetestEligible } from './promotion';

const sub = (
  id: number,
  name: string,
  kind: 'score' | 'comment',
  yearBeforeRetest: number | 'D' | 'CD' | null,
  retest: number | 'D' | 'CD' | null = null,
): PromotionSubjectInput => ({
  subjectId: id,
  name,
  kind,
  value: retest ?? yearBeforeRetest,
  yearBeforeRetest,
  retest,
});

const good: PromotionSubjectInput[] = [sub(1, 'Toán', 'score', 8), sub(2, 'Ngữ văn', 'score', 7.5), sub(3, 'GDTC', 'comment', 'D')];
const weak: PromotionSubjectInput[] = [sub(1, 'Toán', 'score', 4.5), sub(2, 'Ngữ văn', 'score', 7.5), sub(3, 'GDTC', 'comment', 'CD')];

describe('isRetestEligible', () => {
  it('môn điểm < 5,0, môn nhận xét CĐ (theo yearBeforeRetest)', () => {
    expect(isRetestEligible({ kind: 'score', yearBeforeRetest: 4.9 })).toBe(true);
    expect(isRetestEligible({ kind: 'score', yearBeforeRetest: 5.0 })).toBe(false);
    expect(isRetestEligible({ kind: 'comment', yearBeforeRetest: 'CD' })).toBe(true);
    expect(isRetestEligible({ kind: 'comment', yearBeforeRetest: 'D' })).toBe(false);
    expect(isRetestEligible({ kind: 'score', yearBeforeRetest: null })).toBe(false);
  });
});

describe('evaluatePromotion – TT22 Điều 12–14', () => {
  it('nghỉ > 45 buổi → ở lại lớp (kể cả khi thiếu dữ liệu khác)', () => {
    const r = evaluatePromotion({ academicYear: null, conductFinal: null, absences: 46, yearSubjects: [] });
    expect(r.status).toBe('o_lai_lop');
    expect(r.absences).toBe(46);
    expect(r.absenceLimit).toBe(45);
    expect(r.reasons[0]).toContain('vượt quá 45 buổi');
  });

  it('nghỉ đúng 45 buổi → chưa vượt', () => {
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: 'D', absences: 45, yearSubjects: good });
    expect(r.status).toBe('len_lop');
  });

  it('absenceLimit tuỳ chỉnh', () => {
    const r = evaluatePromotion({ academicYear: 'T', conductFinal: 'T', absences: 31, yearSubjects: good, absenceLimit: 30 });
    expect(r.status).toBe('o_lai_lop');
    expect(r.absenceLimit).toBe(30);
  });

  it('thiếu mức học tập hoặc rèn luyện → chưa đủ dữ liệu', () => {
    expect(evaluatePromotion({ academicYear: null, conductFinal: 'D', absences: 0, yearSubjects: good }).status).toBe('chua_du_du_lieu');
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: null, absences: 0, yearSubjects: good });
    expect(r.status).toBe('chua_du_du_lieu');
    expect(r.reasons.some((s) => s.includes('rèn luyện'))).toBe(true);
  });

  it('học tập ≥ Đạt và rèn luyện ≥ Đạt → lên lớp', () => {
    expect(evaluatePromotion({ academicYear: 'D', conductFinal: 'D', absences: 10, yearSubjects: good }).status).toBe('len_lop');
    expect(evaluatePromotion({ academicYear: 'T', conductFinal: 'K', absences: 0, yearSubjects: good }).status).toBe('len_lop');
  });

  it('chỉ học tập CĐ (chưa kiểm tra lại) → kiểm tra lại, liệt kê môn thuộc diện', () => {
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'D', absences: 5, yearSubjects: weak });
    expect(r.status).toBe('kiem_tra_lai');
    expect(r.retestSubjects).toEqual([
      { subjectId: 1, name: 'Toán', value: 4.5 },
      { subjectId: 3, name: 'GDTC', value: 'CD' },
    ]);
    expect(r.reasons.some((s) => s.includes('Môn thuộc diện kiểm tra lại: Toán 4,5; GDTC CĐ'))).toBe(true);
    expect(r.reasons.some((s) => s.includes('Còn 2 môn chưa có kết quả kiểm tra lại'))).toBe(true);
  });

  it('kiểm tra lại một phần (còn môn chưa có kết quả) → vẫn kiểm tra lại', () => {
    const subjects = [sub(1, 'Toán', 'score', 4.5, 5.5), sub(2, 'Ngữ văn', 'score', 7.5), sub(3, 'GDTC', 'comment', 'CD')];
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'D', absences: 5, yearSubjects: subjects });
    expect(r.status).toBe('kiem_tra_lai');
    expect(r.retestSubjects[0]).toEqual({ subjectId: 1, name: 'Toán', value: 5.5 });
    expect(r.reasons.some((s) => s.includes('Toán 4,5 → kiểm tra lại 5,5'))).toBe(true);
  });

  it('đã kiểm tra lại tất cả môn thuộc diện mà vẫn CĐ → ở lại lớp', () => {
    const subjects = [sub(1, 'Toán', 'score', 4.5, 4.0), sub(2, 'Ngữ văn', 'score', 7.5), sub(3, 'GDTC', 'comment', 'CD', 'D')];
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'D', absences: 5, yearSubjects: subjects });
    expect(r.status).toBe('o_lai_lop');
    expect(r.reasons.some((s) => s.includes('vẫn Chưa đạt → không được lên lớp'))).toBe(true);
  });

  it('kiểm tra lại đạt → học tập tính lại ≥ Đạt → lên lớp (retestSubjects vẫn liệt kê với giá trị mới)', () => {
    const subjects = [sub(1, 'Toán', 'score', 4.5, 6.0), sub(2, 'Ngữ văn', 'score', 7.5), sub(3, 'GDTC', 'comment', 'CD', 'D')];
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: 'D', absences: 5, yearSubjects: subjects });
    expect(r.status).toBe('len_lop');
    expect(r.retestSubjects.map((s) => s.value)).toEqual([6.0, 'D']);
  });

  it('học tập CĐ nhưng không xác định được môn thuộc diện → kiểm tra lại kèm lý do cảnh báo cấu hình', () => {
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'D', absences: 0, yearSubjects: good });
    expect(r.status).toBe('kiem_tra_lai');
    expect(r.reasons.some((s) => s.includes('không xác định được môn kiểm tra lại'))).toBe(true);
  });

  it('chỉ rèn luyện CĐ, chưa có kết quả hè → rèn luyện trong hè', () => {
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: 'CD', conductSummer: null, absences: 0, yearSubjects: good });
    expect(r.status).toBe('ren_luyen_he');
    expect(r.retestSubjects).toEqual([]);
  });

  it('rèn luyện CĐ, đã rèn luyện hè vẫn CĐ → ở lại lớp', () => {
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: 'CD', conductSummer: 'CD', absences: 0, yearSubjects: good });
    expect(r.status).toBe('o_lai_lop');
    expect(r.reasons.some((s) => s.includes('Đã rèn luyện trong hè'))).toBe(true);
  });

  it('rèn luyện hè Đạt (conductFinal = Đạt) và học tập Đạt → lên lớp', () => {
    const r = evaluatePromotion({ academicYear: 'D', conductFinal: 'D', conductSummer: 'D', absences: 0, yearSubjects: good });
    expect(r.status).toBe('len_lop');
    expect(r.reasons.some((s) => s.includes('(sau rèn luyện hè)'))).toBe(true);
  });

  it('học tập CĐ và rèn luyện CĐ (chưa hè) → kiểm tra lại và rèn luyện hè', () => {
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'CD', absences: 0, yearSubjects: weak });
    expect(r.status).toBe('kiem_tra_lai_va_ren_luyen_he');
    expect(r.retestSubjects).toHaveLength(2);
  });

  it('học tập CĐ, rèn luyện hè Đạt, chưa kiểm tra lại → kiểm tra lại', () => {
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'D', conductSummer: 'D', absences: 0, yearSubjects: weak });
    expect(r.status).toBe('kiem_tra_lai');
  });

  it('học tập CĐ, rèn luyện hè vẫn CĐ → ở lại lớp (không cần xét kiểm tra lại)', () => {
    const r = evaluatePromotion({ academicYear: 'CD', conductFinal: 'CD', conductSummer: 'CD', absences: 0, yearSubjects: weak });
    expect(r.status).toBe('o_lai_lop');
  });
});
