import type { AttendanceKind, AttendanceSession } from '../../../shared/types';

export interface Cell {
  kind: AttendanceKind | null;
  reason: string;
}

export const EMPTY_CELL: Cell = { kind: null, reason: '' };
export const SESSIONS: ReadonlyArray<AttendanceSession> = ['sang', 'chieu'];
export const SESSION_LABEL: Record<AttendanceSession, string> = { sang: 'Sáng', chieu: 'Chiều' };

export const cellKey = (studentId: number, session: AttendanceSession) => `${studentId}:${session}`;

export function parseCellKey(key: string): { studentId: number; session: AttendanceSession } | null {
  const [a, b] = key.split(':');
  const studentId = Number(a);
  if (!Number.isInteger(studentId) || (b !== 'sang' && b !== 'chieu')) return null;
  return { studentId, session: b };
}

/** Kẹp ngày vào [min, max]. */
export function clampDate(date: string, min: string, max: string): string {
  if (date < min) return min;
  if (date > max) return max;
  return date;
}

/** Liên kết sang trang Tin nhắn với mẫu tin. */
export function zaloLink(studentId: number, template: string, extra?: Record<string, string>): string {
  const sp = new URLSearchParams({ studentId: String(studentId), template });
  if (extra) for (const [k, v] of Object.entries(extra)) sp.set(k, v);
  return `/tin-nhan?${sp.toString()}`;
}

/** Thứ trong tuần: 0 = CN … 6 = T7 (UTC-safe cho chuỗi YYYY-MM-DD). */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
