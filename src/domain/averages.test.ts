import { describe, expect, it } from 'vitest';
import { commentSemesterLevel, commentYearLevel, missingColumns, semesterAverage, yearAverage } from './averages';

describe('semesterAverage – ĐTBmhk = (ΣĐĐGtx + 2·gk + 3·ck)/(số tx + 5)', () => {
  it('txCount 3: [7, 8, 6,5], gk 7, ck 8 → 7,4', () => {
    const r = semesterAverage([7, 8, 6.5], 7, 8, 3);
    expect(r).toEqual({ average: 7.4, complete: true, missing: [] });
  });

  it('txCount 2: [8, 9], gk 7,5, ck 8 → 8,0', () => {
    expect(semesterAverage([8, 9], 7.5, 8, 2).average).toBe(8.0);
  });

  it('txCount 4: [9, 8,5, 9, 10], gk 8, ck 9 → (36,5 + 16 + 27)/9 = 79,5/9 = 8,83 → 8,8', () => {
    expect(semesterAverage([9, 8.5, 9, 10], 8, 9, 4).average).toBe(8.8);
  });

  it('trường hợp .x5 chính xác: [6, 7], gk 6, ck 6,5 → (13 + 12 + 19,5)/7 = 44,5/7 = 6,357 → 6,4', () => {
    expect(semesterAverage([6, 7], 6, 6.5, 2).average).toBe(6.4);
  });

  it('[5, 5], gk 5, ck 5,5 → (10 + 10 + 16,5)/7 = 36,5/7 = 5,214 → 5,2', () => {
    expect(semesterAverage([5, 5], 5, 5.5, 2).average).toBe(5.2);
  });

  it('điểm toàn 0 → 0; toàn 10 → 10', () => {
    expect(semesterAverage([0, 0, 0], 0, 0, 3).average).toBe(0);
    expect(semesterAverage([10, 10, 10, 10], 10, 10, 4).average).toBe(10);
  });

  it('thiếu tx → null + missing đúng vị trí', () => {
    const r = semesterAverage([7, null, 8], 7, 8, 3);
    expect(r.average).toBeNull();
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(['tx2']);
  });

  it('mảng tx ngắn hơn txCount → các vị trí thiếu là missing', () => {
    const r = semesterAverage([7], 7, 8, 3);
    expect(r.missing).toEqual(['tx2', 'tx3']);
    expect(r.average).toBeNull();
  });

  it('mảng tx dài hơn txCount → chỉ lấy txCount phần tử đầu', () => {
    const r = semesterAverage([7, 8, 6.5, 1, 1], 7, 8, 3);
    expect(r.average).toBe(7.4);
    expect(r.complete).toBe(true);
  });

  it('thiếu gk/ck → missing liệt kê gk, ck', () => {
    expect(semesterAverage([7, 8], null, null, 2).missing).toEqual(['gk', 'ck']);
    expect(semesterAverage([null, 8], 7, null, 2).missing).toEqual(['tx1', 'ck']);
  });

  it('missingColumns với txCount 0 chỉ xét gk, ck', () => {
    expect(missingColumns([], null, 5, 0)).toEqual(['gk']);
  });
});

describe('yearAverage – ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII)/3', () => {
  it.each([
    [6.4, 7.9, 7.4],
    [5.0, 4.9, 4.9], // 4,9333 → 4,9
    [8.0, 8.0, 8.0],
    [7.0, 7.5, 7.3], // 22/3 = 7,333
    [6.5, 6.4, 6.4], // 19,3/3 = 6,433
    [4.9, 5.0, 5.0], // 14,9/3 = 4,9666 → 5,0
    [3.4, 3.5, 3.5], // 10,4/3 = 3,4666 → 3,5
    [10, 10, 10],
    [0, 0, 0],
    [9.0, 8.9, 8.9], // 26,8/3 = 8,933
    [7.4, 7.5, 7.5], // 22,4/3 = 7,4666 → 7,5
    [7.6, 7.4, 7.5], // 22,4/3 → 7,5 (hoán vị khác cho cùng tổng)
    [5.1, 4.9, 5.0], // 14,9/3 → 5,0 (dùng số nguyên, không bị 4,96666 → 4,9)
  ])('yearAverage(%s, %s) = %s', (hk1, hk2, expected) => {
    expect(yearAverage(hk1, hk2)).toBe(expected);
  });

  it('thiếu một học kì → null', () => {
    expect(yearAverage(null, 7)).toBeNull();
    expect(yearAverage(7, null)).toBeNull();
  });
});

describe('commentSemesterLevel – môn nhận xét theo học kì', () => {
  it('đủ số lần, tất cả Đ → Đ', () => {
    expect(commentSemesterLevel(['D', 'D'], 'D', 'D', 2)).toEqual({ level: 'D', complete: true, missing: [] });
  });

  it('đủ số lần, có một CĐ → CĐ', () => {
    expect(commentSemesterLevel(['D', 'CD'], 'D', 'D', 2).level).toBe('CD');
    expect(commentSemesterLevel(['D', 'D'], 'D', 'CD', 2).level).toBe('CD');
  });

  it('thiếu lần đánh giá → level null, complete=false, missing liệt kê', () => {
    const r = commentSemesterLevel(['D', null], 'D', null, 2);
    expect(r.level).toBeNull();
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(['tx2', 'ck']);
  });

  it('thiếu lần nhưng đã có CĐ → vẫn null (không tự suy CĐ)', () => {
    expect(commentSemesterLevel(['CD', null], 'D', 'D', 2).level).toBeNull();
  });

  it('mảng tx dài hơn txCount → phần dư không được xét', () => {
    expect(commentSemesterLevel(['D', 'D', 'CD'], 'D', 'D', 2).level).toBe('D');
  });
});

describe('commentYearLevel – môn nhận xét cả năm (TT22 Điều 9.1a)', () => {
  it('mặc định theo kết quả học kì II (hk2_D)', () => {
    expect(commentYearLevel('CD', 'D')).toBe('D');
    expect(commentYearLevel('D', 'CD')).toBe('CD');
    expect(commentYearLevel('D', 'D')).toBe('D');
    expect(commentYearLevel('CD', 'CD')).toBe('CD');
  });

  it("tuỳ chọn 'both_D': Đ chỉ khi cả hai học kì Đ", () => {
    expect(commentYearLevel('D', 'D', 'both_D')).toBe('D');
    expect(commentYearLevel('CD', 'D', 'both_D')).toBe('CD');
    expect(commentYearLevel('D', 'CD', 'both_D')).toBe('CD');
  });

  it('thiếu dữ liệu → null với cả hai quy tắc', () => {
    expect(commentYearLevel(null, 'D')).toBeNull();
    expect(commentYearLevel('D', null, 'hk2_D')).toBeNull();
    expect(commentYearLevel(null, 'D', 'both_D')).toBeNull();
  });
});
