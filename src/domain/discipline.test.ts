import { describe, expect, it } from 'vitest';
import { MEASURE_RANK, SEVERITY_DEGREE, suggestMeasure } from './discipline';

describe('suggestMeasure – gợi ý biện pháp kỷ luật theo TT19/2025', () => {
  const date = '2026-10-20';

  it('mức độ 1, chưa có biện pháp trước đó → Nhắc nhở (khoản 1)', () => {
    const r = suggestMeasure({ severity: 'nhe', priorMeasures: [], date });
    expect(r.measure).toBe('nhac_nho');
    expect(r.legalBasis).toBe('TT19/2025 Điều 15 khoản 1');
    expect(r.reason).toContain('Nhắc nhở');
  });

  it('mức độ 1, đã bị nhắc nhở → Phê bình (khoản 2)', () => {
    const r = suggestMeasure({ severity: 'nhe', priorMeasures: [{ measure: 'nhac_nho', date: '2026-09-15', severity: 'nhe' }], date });
    expect(r.measure).toBe('phe_binh');
    expect(r.legalBasis).toBe('TT19/2025 Điều 15 khoản 2');
    expect(r.reason).toContain('Đã bị nhắc nhở');
  });

  it('mức độ 2, chưa bị phê bình → Phê bình', () => {
    const r = suggestMeasure({ severity: 'vua', priorMeasures: [{ measure: 'nhac_nho', date: '2026-09-15', severity: 'nhe' }], date });
    expect(r.measure).toBe('phe_binh');
    expect(r.reason).toContain('Vi phạm mức 2');
  });

  it('mức độ 2, đã bị phê bình → Yêu cầu viết bản tự kiểm điểm (khoản 3)', () => {
    const r = suggestMeasure({ severity: 'vua', priorMeasures: [{ measure: 'phe_binh', date: '2026-10-01', severity: 'vua' }], date });
    expect(r.measure).toBe('tu_kiem_diem');
    expect(r.legalBasis).toBe('TT19/2025 Điều 15 khoản 3');
    expect(r.reason).toContain('Đã bị phê bình');
  });

  it('mức độ 3 → Yêu cầu viết bản tự kiểm điểm bất kể lịch sử', () => {
    expect(suggestMeasure({ severity: 'nang', priorMeasures: [], date }).measure).toBe('tu_kiem_diem');
  });

  it('mức độ 1 sau khi đã bị tự kiểm điểm → Phê bình (không leo thang thêm)', () => {
    const r = suggestMeasure({ severity: 'nhe', priorMeasures: [{ measure: 'tu_kiem_diem', date: '2026-10-01', severity: 'nang' }], date });
    expect(r.measure).toBe('phe_binh');
  });

  it('biện pháp ngoài cửa sổ thời gian hoặc sau ngày xét không được tính', () => {
    const priors = [
      { measure: 'nhac_nho' as const, date: '2025-10-01', severity: 'nhe' as const }, // > 365 ngày
      { measure: 'phe_binh' as const, date: '2026-10-25', severity: 'vua' as const }, // sau ngày xét
    ];
    expect(suggestMeasure({ severity: 'nhe', priorMeasures: priors, date }).measure).toBe('nhac_nho');
    expect(suggestMeasure({ severity: 'nhe', priorMeasures: priors, date, windowDays: 400 }).measure).toBe('phe_binh');
  });

  it("biện pháp 'khac' hoặc null không tính leo thang", () => {
    const priors = [
      { measure: 'khac' as const, date: '2026-10-01', severity: 'nhe' as const },
      { measure: null, date: '2026-10-02', severity: 'nhe' as const },
    ];
    expect(suggestMeasure({ severity: 'nhe', priorMeasures: priors, date }).measure).toBe('nhac_nho');
  });

  it('MEASURE_RANK và SEVERITY_DEGREE', () => {
    expect(MEASURE_RANK.nhac_nho).toBeLessThan(MEASURE_RANK.phe_binh);
    expect(MEASURE_RANK.phe_binh).toBeLessThan(MEASURE_RANK.tu_kiem_diem);
    expect(MEASURE_RANK.khac).toBe(0);
    expect(SEVERITY_DEGREE).toEqual({ nhe: 1, vua: 2, nang: 3 });
  });
});
