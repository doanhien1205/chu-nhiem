import type { ClassInfo, Period, Semester } from '../../shared/types';
import { PERIOD_LABEL } from '../../shared/labels';
import { toISODate } from './format';

type ClassDates = Pick<ClassInfo, 'hk1Start' | 'hk1End' | 'hk2Start' | 'hk2End'>;

function isoOf(d: Date | string): string {
  return typeof d === 'string' ? d : toISODate(d);
}

/** Học kì hiện tại: đến hết `hk1End` là HK I, sau đó là HK II. */
export function currentSemester(classInfo: Pick<ClassInfo, 'hk1End'>, today: Date | string = new Date()): Semester {
  return isoOf(today) <= classInfo.hk1End ? 1 : 2;
}

/**
 * Kì đánh giá ứng với một ngày: trong/ trước HK I → 'hk1', trong HK II → 'hk2',
 * sau khi kết thúc HK II → 'year' (đã có đủ dữ liệu cả năm).
 */
export function periodOfDate(classInfo: ClassDates, date: Date | string = new Date()): Period {
  const iso = isoOf(date);
  if (iso <= classInfo.hk1End) return 'hk1';
  if (iso <= classInfo.hk2End) return 'hk2';
  return 'year';
}

/** Học kì tương ứng với một ngày (dùng khi ghi vi phạm/điểm danh). */
export function semesterOfDate(classInfo: Pick<ClassInfo, 'hk1End'>, date: Date | string): Semester {
  return currentSemester(classInfo, date);
}

/** Khoảng ngày của học kì. */
export function semesterRange(classInfo: ClassDates, semester: Semester): { from: string; to: string } {
  return semester === 1
    ? { from: classInfo.hk1Start, to: classInfo.hk1End }
    : { from: classInfo.hk2Start, to: classInfo.hk2End };
}

/** Khoảng ngày của kì đánh giá (cả năm = từ đầu HK I đến hết HK II). */
export function periodRange(classInfo: ClassDates, period: Period): { from: string; to: string } {
  if (period === 'hk1') return semesterRange(classInfo, 1);
  if (period === 'hk2') return semesterRange(classInfo, 2);
  return { from: classInfo.hk1Start, to: classInfo.hk2End };
}

export function semesterToPeriod(semester: Semester): Period {
  return semester === 1 ? 'hk1' : 'hk2';
}

export function periodToSemester(period: Period): Semester | null {
  if (period === 'hk1') return 1;
  if (period === 'hk2') return 2;
  return null;
}

/** "Học kì I" / "Học kì II" */
export function semesterLabel(semester: Semester): string {
  return PERIOD_LABEL[semesterToPeriod(semester)];
}

/** Năm học mặc định theo ngày hiện tại: từ tháng 8 trở đi là năm học mới. */
export function defaultSchoolYear(today: Date = new Date()): string {
  const y = today.getMonth() + 1 >= 8 ? today.getFullYear() : today.getFullYear() - 1;
  return `${y}-${y + 1}`;
}

/** Mốc học kì mặc định cho một năm học 'YYYY-YYYY' (GVCN có thể sửa lại). */
export function defaultSemesterDates(schoolYear: string): ClassDates {
  const start = Number(schoolYear.slice(0, 4));
  const y1 = Number.isFinite(start) ? start : new Date().getFullYear();
  const y2 = y1 + 1;
  return {
    hk1Start: `${y1}-09-05`,
    hk1End: `${y2}-01-11`,
    hk2Start: `${y2}-01-12`,
    hk2End: `${y2}-05-31`,
  };
}
