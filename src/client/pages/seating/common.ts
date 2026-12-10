/** Hằng số & hàm dùng chung cho trang Sơ đồ lớp. */
import type {
  AutoArrangeStrategy,
  DoorPosition,
  Seat,
  SeatingLayout,
  SeatingOverlayStudent,
  SeatingRoom,
  TeacherDeskPosition,
  WindowsSide,
} from '../../../shared/types';
import type { Occupant } from '../../components/classroom3d';

export const AUTO_ARRANGE_OPTIONS: ReadonlyArray<{ value: AutoArrangeStrategy; label: string; description: string }> = [
  { value: 'alphabet', label: 'Theo thứ tự tên', description: 'Xếp theo tên tiếng Việt (A→Z) từ bàn đầu đến bàn cuối.' },
  { value: 'alternate_gender', label: 'Nam nữ xen kẽ', description: 'Mỗi bàn đôi một bạn nam, một bạn nữ khi có thể.' },
  { value: 'by_group', label: 'Theo tổ', description: 'Mỗi tổ ngồi thành một khối cột liền nhau.' },
  { value: 'random', label: 'Ngẫu nhiên', description: 'Xáo trộn toàn bộ học sinh vào các chỗ.' },
  { value: 'keep_locked_shuffle', label: 'Xáo trộn, giữ chỗ cố định', description: 'Xáo trộn nhưng giữ nguyên các chỗ đã khoá.' },
];

export const TEACHER_DESK_LABEL: Record<TeacherDeskPosition, string> = { left: 'Bên trái', center: 'Ở giữa', right: 'Bên phải' };
export const DOOR_LABEL: Record<DoorPosition, string> = {
  'front-left': 'Đầu lớp, bên trái',
  'front-right': 'Đầu lớp, bên phải',
  'back-left': 'Cuối lớp, bên trái',
  'back-right': 'Cuối lớp, bên phải',
};
export const WINDOWS_LABEL: Record<WindowsSide, string> = { left: 'Bên trái', right: 'Bên phải', both: 'Hai bên', none: 'Không có' };

/** Màu chấm/vạch theo tổ (2D) */
const GROUP_DOTS = ['bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-fuchsia-500', 'bg-lime-500', 'bg-rose-500', 'bg-indigo-500', 'bg-teal-500'];
export const groupDot = (g: number | null | undefined): string | undefined => (g ? GROUP_DOTS[(g - 1) % GROUP_DOTS.length] : undefined);

export interface OverlayToggles {
  labels: boolean;
  attendance: boolean;
  alerts: boolean;
  checkins: boolean;
  birthdays: boolean;
  groups: boolean;
}
export const DEFAULT_TOGGLES: OverlayToggles = { labels: true, attendance: true, alerts: true, checkins: true, birthdays: true, groups: false };
export const TOGGLE_LABEL: Record<keyof OverlayToggles, string> = {
  labels: 'Nhãn tên',
  attendance: 'Điểm danh hôm nay',
  alerts: 'Cảnh báo',
  checkins: 'Check-in',
  birthdays: 'Sinh nhật',
  groups: 'Tô màu theo tổ (2D)',
};

export function defaultRoom(studentCount: number): SeatingRoom {
  return {
    rows: Math.min(12, Math.max(1, Math.ceil(Math.max(studentCount, 1) / 8))),
    cols: 4,
    deskType: 'double',
    aisles: [1],
    teacherDesk: 'center',
    door: 'front-left',
    windowsSide: 'left',
  };
}

export function occupantFor(s: SeatingOverlayStudent, t: OverlayToggles): Occupant {
  return {
    label: s.name,
    shortLabel: s.shortName,
    gender: s.gender,
    role: s.role,
    status: t.attendance ? (s.absentToday === 'co_phep' ? 'absent_excused' : s.absentToday === 'khong_phep' ? 'absent_unexcused' : 'present') : 'present',
    alert: t.alerts ? (s.alerts.danger > 0 ? 'danger' : s.alerts.warning > 0 ? 'warning' : null) : null,
    checkedIn: t.checkins && Boolean(s.checkedInAt),
    birthday: t.birthdays && s.birthdayToday,
    averageScore: s.averageScore,
  };
}

/** Dựng occupants (khoá = seat.id) từ sơ đồ + lớp phủ trạng thái */
export function buildOccupants(
  seats: ReadonlyArray<Seat>,
  overlay: ReadonlyMap<number, SeatingOverlayStudent>,
  t: OverlayToggles,
  nameOf: (id: number) => string,
): Record<string, Occupant> {
  const out: Record<string, Occupant> = {};
  for (const seat of seats) {
    if (seat.studentId === null) continue;
    const s = overlay.get(seat.studentId);
    out[seat.id] = s ? occupantFor(s, t) : { label: nameOf(seat.studentId), shortLabel: nameOf(seat.studentId).split(/\s+/).slice(-1)[0] };
  }
  return out;
}

/** Áp dụng gán/đổi chỗ cục bộ (cập nhật lạc quan) – cùng quy tắc với máy chủ */
export function applyAssign(layout: SeatingLayout, seatId: string, studentId: number | null): SeatingLayout {
  const seats = layout.seats.map((s) => ({ ...s }));
  const target = seats.find((s) => s.id === seatId);
  if (!target) return layout;
  if (studentId === null) target.studentId = null;
  else {
    const from = seats.find((s) => s.studentId === studentId);
    const displaced = target.studentId;
    if (from) from.studentId = displaced;
    target.studentId = studentId;
  }
  return { ...layout, seats };
}

export function applySwap(layout: SeatingLayout, a: string, b: string): SeatingLayout {
  const seats = layout.seats.map((s) => ({ ...s }));
  const sa = seats.find((s) => s.id === a);
  const sb = seats.find((s) => s.id === b);
  if (!sa || !sb) return layout;
  const t = sa.studentId;
  sa.studentId = sb.studentId;
  sb.studentId = t;
  return { ...layout, seats };
}

/** Thân PUT seats (giữ đủ trường theo seatSchema) */
export const seatsBody = (seats: ReadonlyArray<Seat>): Seat[] =>
  seats.map((s) => ({ id: s.id, row: s.row, col: s.col, side: s.side, studentId: s.studentId, locked: Boolean(s.locked) }));
