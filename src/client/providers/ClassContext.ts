import { createContext, useContext } from 'react';
import type { ClassInfo, Period, Semester } from '../../shared/types';

export interface ClassContextValue {
  /** Lớp đang chủ nhiệm (luôn có khi ở trong ClassProvider) */
  classInfo: ClassInfo;
  classId: number;
  /** Học kì hiện tại tính từ hôm nay so với hk1End */
  semester: Semester;
  /** Kì đánh giá ứng với hôm nay (hk1 / hk2 / year) */
  period: Period;
  /** Hôm nay 'YYYY-MM-DD' */
  today: string;
  /** Tải lại thông tin lớp hiện tại */
  refresh: () => Promise<unknown>;
}

export const ClassContext = createContext<ClassContextValue | null>(null);

/** Lớp hiện tại – chỉ dùng bên trong `<ClassProvider>`. */
export function useCurrentClass(): ClassContextValue {
  const v = useContext(ClassContext);
  if (!v) throw new Error('useCurrentClass() phải được dùng bên trong <ClassProvider>');
  return v;
}

/** Như useCurrentClass nhưng trả null khi chưa có lớp (dùng ở màn hình ngoài shell). */
export function useOptionalCurrentClass(): ClassContextValue | null {
  return useContext(ClassContext);
}
