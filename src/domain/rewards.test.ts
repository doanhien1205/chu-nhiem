import { describe, expect, it } from 'vitest';
import { countGe9, rewardTitle } from './rewards';

describe('rewardTitle – khen thưởng cuối năm (TT22 Điều 15)', () => {
  const six9 = [9.0, 9.5, 9.2, 10, 9.1, 9.0, 8.0, 7.5];

  it('Tốt + Tốt + ≥ 6 môn ≥ 9,0 → Học sinh Xuất sắc', () => {
    expect(rewardTitle('T', 'T', six9)).toBe('xuat_sac');
  });

  it('Tốt + Tốt nhưng chỉ 5 môn ≥ 9,0 → Học sinh Giỏi', () => {
    expect(rewardTitle('T', 'T', [9, 9, 9, 9, 9, 8.9, 8, 8])).toBe('gioi');
  });

  it('biên 9,0 đếm, 8,9 không; null bị bỏ qua', () => {
    expect(countGe9([9.0, 8.9, null, 9.0])).toBe(2);
    expect(rewardTitle('T', 'T', [9, 9, 9, 9, 9, null, 9, 8])).toBe('xuat_sac');
  });

  it('học tập Tốt nhưng rèn luyện Khá → không danh hiệu', () => {
    expect(rewardTitle('T', 'K', six9)).toBeNull();
  });

  it('rèn luyện Tốt nhưng học tập Khá → không danh hiệu', () => {
    expect(rewardTitle('K', 'T', six9)).toBeNull();
  });

  it('thiếu dữ liệu → null', () => {
    expect(rewardTitle(null, 'T', six9)).toBeNull();
    expect(rewardTitle('T', null, six9)).toBeNull();
  });

  it('Tốt + Tốt nhưng không có điểm nào → Giỏi', () => {
    expect(rewardTitle('T', 'T', [])).toBe('gioi');
  });
});
