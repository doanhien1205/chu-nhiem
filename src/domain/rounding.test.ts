import { describe, expect, it } from 'vitest';
import { divideRoundHalfUp1, divideToTenths, fromTenths, gteTenths, ltTenths, roundHalfUp1, toTenths } from './rounding';

describe('toTenths – đổi điểm sang phần mười', () => {
  it.each([
    [6.3, 63],
    [0, 0],
    [10, 100],
    [7.5, 75],
    [0.1, 1],
    [9.9, 99],
    [4.35, 44], // > 1 chữ số thập phân → làm tròn về phần mười gần nhất
    [1.15, 12],
    [0.3 + 0.6, 9], // 0.8999999999999999
    [2.3 * 3, 69], // 6.8999999999999995
  ])('toTenths(%s) = %s', (v, expected) => {
    expect(toTenths(v)).toBe(expected);
  });

  it('fromTenths là nghịch đảo', () => {
    expect(fromTenths(63)).toBe(6.3);
    expect(fromTenths(toTenths(8.4))).toBe(8.4);
  });

  it('ném lỗi với NaN/Infinity', () => {
    expect(() => toTenths(Number.NaN)).toThrow(RangeError);
    expect(() => toTenths(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('roundHalfUp1 – làm tròn nửa lên 1 chữ số thập phân', () => {
  it.each([
    [6.25, 6.3],
    [6.35, 6.4],
    [7.449, 7.4],
    [7.45, 7.5],
    [8.45, 8.5], // 8.45 lưu nhị phân là 8.4499999…
    [1.005, 1.0],
    [2.675, 2.7],
    [0.05, 0.1],
    [0.049, 0.0],
    [0, 0],
    [10, 10],
    [9.95, 10.0],
    [9.94, 9.9],
    [4.9333333, 4.9],
    [7.4375, 7.4],
    [123456.75, 123456.8], // số lớn
    [1.005 * 3, 3.0], // 3.0149999999999997 → 3.0
    [0.1 + 0.2, 0.3], // 0.30000000000000004
    [6.3, 6.3], // đã tròn thì giữ nguyên
    [-6.25, -6.3], // âm: đối xứng
  ])('roundHalfUp1(%s) = %s', (v, expected) => {
    expect(roundHalfUp1(v)).toBe(expected);
  });

  it('không dùng toFixed: toFixed cho kết quả sai với 8.45 còn hàm thì đúng', () => {
    expect((8.45).toFixed(1)).toBe('8.4');
    expect(roundHalfUp1(8.45)).toBe(8.5);
  });
});

describe('divideRoundHalfUp1 / divideToTenths – chia nguyên làm tròn nửa lên', () => {
  it('ví dụ TT22: tx = [7; 8; 6,5], gk = 7, ck = 8 → 59,5/8 = 7,4375 → 7,4', () => {
    const sum = toTenths(7) + toTenths(8) + toTenths(6.5) + 2 * toTenths(7) + 3 * toTenths(8);
    expect(sum).toBe(595);
    expect(divideRoundHalfUp1(sum, 3 + 5)).toBe(7.4);
  });

  it('((8 + 9) + 2·7,5 + 3·8) / 7 = 56/7 = 8,0', () => {
    const sum = toTenths(8) + toTenths(9) + 2 * toTenths(7.5) + 3 * toTenths(8);
    expect(sum).toBe(560);
    expect(divideRoundHalfUp1(sum, 2 + 5)).toBe(8.0);
  });

  it.each([
    [125, 2, 6.3], // 6,25 → 6,3
    [127, 2, 6.4], // 6,35 → 6,4
    [745, 10, 7.5], // 7,45 → 7,5
    [149, 2, 7.5], // 7,45 → 7,5
    [222, 3, 7.4], // (6,4 + 2·7,9)/3 = 7,4
    [148, 3, 4.9], // (5,0 + 2·4,9)/3 = 4,933 → 4,9
    [100, 3, 3.3], // 3,333 → 3,3
    [200, 3, 6.7], // 6,666 → 6,7
    [0, 5, 0],
    [500, 5, 10],
    [45, 10, 0.5], // 0,45 → 0,5 (vì làm tròn về phần mười: 4,5 phần mười → 5)
    [44, 10, 0.4],
    [55, 10, 0.6],
    [300, 8, 3.8], // 37,5 phần mười → 38
  ])('divideRoundHalfUp1(%s, %s) = %s', (num, den, expected) => {
    expect(divideRoundHalfUp1(num, den)).toBe(expected);
  });

  it('divideToTenths trả số nguyên phần mười', () => {
    expect(divideToTenths(595, 8)).toBe(74);
    expect(divideToTenths(125, 2)).toBe(63);
  });

  it('mẫu số không hợp lệ → lỗi', () => {
    expect(() => divideToTenths(10, 0)).toThrow(RangeError);
    expect(() => divideToTenths(10, -3)).toThrow(RangeError);
    expect(() => divideToTenths(10, 2.5)).toThrow(RangeError);
  });
});

describe('so sánh theo phần mười', () => {
  it('2.3·3 = 6.8999999999999995 vẫn ≥ 6,9 khi so theo phần mười', () => {
    expect(2.3 * 3).not.toBe(6.9);
    expect(2.3 * 3 >= 6.9).toBe(false);
    expect(gteTenths(2.3 * 3, 6.9)).toBe(true);
    expect(ltTenths(2.3 * 3, 6.9)).toBe(false);
    expect(ltTenths(6.4, 6.5)).toBe(true);
    expect(ltTenths(6.5, 6.5)).toBe(false);
    expect(gteTenths(6.49999999999, 6.5)).toBe(true); // nhiễu nhị phân quanh 6,5
  });
});
