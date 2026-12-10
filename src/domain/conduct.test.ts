import { describe, expect, it } from 'vitest';
import type { Level4 } from '../shared/types';
import { conductFinal, conductYear, levelAtLeast, suggestConduct } from './conduct';

describe('conductYear – bảng 16 tổ hợp HK I × HK II (TT22 Điều 8)', () => {
  const table: Array<[Level4, Level4, Level4]> = [
    ['T', 'T', 'T'],
    ['T', 'K', 'K'],
    ['T', 'D', 'K'],
    ['T', 'CD', 'CD'],
    ['K', 'T', 'T'],
    ['K', 'K', 'K'],
    ['K', 'D', 'D'],
    ['K', 'CD', 'CD'],
    ['D', 'T', 'K'],
    ['D', 'K', 'K'],
    ['D', 'D', 'D'],
    ['D', 'CD', 'CD'],
    ['CD', 'T', 'K'],
    ['CD', 'K', 'D'],
    ['CD', 'D', 'D'],
    ['CD', 'CD', 'CD'],
  ];
  it.each(table)('HK I %s × HK II %s → %s', (hk1, hk2, expected) => {
    expect(conductYear(hk1, hk2)).toBe(expected);
  });

  it('đủ 16 tổ hợp', () => {
    expect(table).toHaveLength(16);
  });

  it('thiếu một học kì → null', () => {
    expect(conductYear(null, 'T')).toBeNull();
    expect(conductYear('T', null)).toBeNull();
  });
});

describe('conductFinal – rèn luyện lại trong hè', () => {
  it('cả năm CĐ và có kết quả hè → lấy kết quả hè', () => {
    expect(conductFinal('CD', 'D')).toBe('D');
    expect(conductFinal('CD', 'CD')).toBe('CD');
    expect(conductFinal('CD', 'K')).toBe('K'); // nhập mức khác vẫn trả như nhập
  });

  it('cả năm CĐ chưa có hè → CĐ', () => {
    expect(conductFinal('CD', null)).toBe('CD');
  });

  it('cả năm ≥ Đạt → bỏ qua kết quả hè', () => {
    expect(conductFinal('D', 'CD')).toBe('D');
    expect(conductFinal('T', 'D')).toBe('T');
  });

  it('cả năm null → null', () => {
    expect(conductFinal(null, 'D')).toBeNull();
  });
});

describe('suggestConduct – gợi ý mức rèn luyện (heuristic)', () => {
  const base = { violations: 0, violationPoints: 0, severeViolations: 0, commendations: 0, unexcusedAbsences: 0, measures: [] as never[] };

  it('không vi phạm → Tốt (100 điểm)', () => {
    const r = suggestConduct(base);
    expect(r.level).toBe('T');
    expect(r.reason).toContain('100');
    expect(r.reason).toContain('Tốt');
  });

  it('3 vi phạm 12 điểm, 2 lần khen → 92 → Tốt', () => {
    const r = suggestConduct({ ...base, violations: 3, violationPoints: 12, commendations: 2 });
    expect(r.level).toBe('T');
    expect(r.reason).toContain('92');
  });

  it('điểm 89 → Khá', () => {
    expect(suggestConduct({ ...base, violations: 4, violationPoints: 11 }).level).toBe('K');
  });

  it('điểm cao nhưng có 1 vi phạm nặng → Khá', () => {
    expect(suggestConduct({ ...base, violations: 1, violationPoints: 10, severeViolations: 1 }).level).toBe('K');
  });

  it('điểm cao nhưng bị yêu cầu viết bản tự kiểm điểm → Khá', () => {
    const r = suggestConduct({ ...base, violations: 1, violationPoints: 5, measures: ['tu_kiem_diem'] as never[] });
    expect(r.level).toBe('K');
    expect(r.reason).toContain('tự kiểm điểm');
  });

  it('2 vi phạm nặng dù điểm ≥ 75 → Đạt', () => {
    expect(suggestConduct({ ...base, violations: 2, violationPoints: 20, severeViolations: 2 }).level).toBe('D');
  });

  it('điểm 60 → Đạt; điểm 30 → Chưa đạt', () => {
    expect(suggestConduct({ ...base, violations: 10, violationPoints: 40 }).level).toBe('D');
    expect(suggestConduct({ ...base, violations: 20, violationPoints: 70 }).level).toBe('CD');
  });

  it('basePoints tuỳ chỉnh và nghỉ không phép xuất hiện trong lý do', () => {
    const r = suggestConduct({ ...base, violationPoints: 10, unexcusedAbsences: 2 }, 80);
    expect(r.level).toBe('D'); // 70
    expect(r.reason).toContain('nghỉ không phép 2 buổi');
  });

  it('levelAtLeast', () => {
    expect(levelAtLeast('K', 'D')).toBe(true);
    expect(levelAtLeast('CD', 'D')).toBe(false);
  });
});
