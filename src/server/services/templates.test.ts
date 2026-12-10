import { describe, expect, it } from 'vitest';
import { buildTemplateContext, renderTemplate, templatePlaceholders, zaloDeepLink } from './templates';
import type { ClassInfo } from '../../shared/types';

const cls: ClassInfo = {
  id: 1,
  name: '7A',
  grade: 7,
  schoolYear: '2026-2027',
  schoolName: 'THCS Nguyễn Du',
  teacherName: 'Nguyễn Thị Hương',
  teacherPhone: '0912345678',
  hk1Start: '2026-09-05',
  hk1End: '2027-01-15',
  hk2Start: '2027-01-16',
  hk2End: '2027-05-31',
  isCurrent: true,
  note: '',
  createdAt: '',
  updatedAt: '',
};

describe('renderTemplate', () => {
  it('thay placeholder và bỏ khoá không có giá trị', () => {
    expect(renderTemplate('Em {{ten_hs}} lớp {{ lop }} {{khong_co}}.', { ten_hs: 'An', lop: '7A' })).toBe('Em An lớp 7A .');
  });
  it('liệt kê placeholder', () => {
    expect(templatePlaceholders('{{a}} {{b}} {{a}}')).toEqual(['a', 'b']);
  });
});

describe('buildTemplateContext', () => {
  it('điền thông tin lớp, học sinh, phụ huynh, ngày', () => {
    const ctx = buildTemplateContext({
      classInfo: cls,
      student: { fullName: 'Trần Văn An', code: 'HS001' },
      guardian: { name: 'Trần Văn Bình', relation: 'bo' },
      date: '2026-10-24',
      semester: 1,
      extra: { mon: 'Toán', diem: '4,5' },
    });
    expect(ctx.ten_ph).toBe('anh Trần Văn Bình');
    expect(ctx.ngay).toBe('24/10/2026');
    expect(ctx.hoc_ki).toBe('học kì I');
    expect(ctx.mon).toBe('Toán');
    expect(ctx.gvcn).toBe('Nguyễn Thị Hương');
  });
});

describe('zaloDeepLink', () => {
  it('chuyển 0xxx thành 84xxx', () => {
    expect(zaloDeepLink('0912 345 678')).toBe('https://zalo.me/84912345678');
    expect(zaloDeepLink('')).toBeNull();
  });
});
