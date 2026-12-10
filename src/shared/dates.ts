import type { ClassInfo, Period, Semester } from './types';

type ClassDates = Pick<ClassInfo, 'hk1Start' | 'hk1End' | 'hk2Start' | 'hk2End'>;

/** Học kì chứa một ngày (ngày trước hk2Start → HK1) */
export function semesterOfDate(cls: ClassDates, date: string): Semester {
  return date >= cls.hk2Start ? 2 : 1;
}

/** Học kì hiện tại theo ngày hôm nay */
export function currentSemester(cls: ClassDates, today: string): Semester {
  return semesterOfDate(cls, today);
}

/** Khoảng ngày [from, to] của một kì */
export function periodRange(cls: ClassDates, period: Period): { from: string; to: string } {
  if (period === 'hk1') return { from: cls.hk1Start, to: cls.hk1End };
  if (period === 'hk2') return { from: cls.hk2Start, to: cls.hk2End };
  return { from: cls.hk1Start, to: cls.hk2End };
}

export function periodOfSemester(s: Semester): Period {
  return s === 1 ? 'hk1' : 'hk2';
}

/** Cộng ngày vào chuỗi YYYY-MM-DD (UTC-safe) */
export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Khoảng tuần chứa `date` (weekStartsOn: 1 = thứ Hai, 0 = Chủ nhật) */
export function weekRange(date: string, weekStartsOn: 0 | 1 = 1): { from: string; to: string } {
  const d = new Date(date + 'T00:00:00Z');
  const dow = d.getUTCDay(); // 0 = CN
  const diff = (dow - weekStartsOn + 7) % 7;
  const from = addDays(date, -diff);
  return { from, to: addDays(from, 6) };
}

/** Số ngày giữa hai ngày (b - a) */
export function diffDays(a: string, b: string): number {
  return Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86400000);
}

/** dd/MM/yyyy */
export function formatDateVN(date: string | null | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Mặc định mốc học kì theo khung năm học phổ biến của Bộ GD&ĐT */
export function defaultSemesterDates(schoolYear: string): ClassDates {
  const [y1, y2] = schoolYear.split('-').map(Number) as [number, number];
  return {
    hk1Start: `${y1}-09-05`,
    hk1End: `${y2}-01-15`,
    hk2Start: `${y2}-01-16`,
    hk2End: `${y2}-05-31`,
  };
}
