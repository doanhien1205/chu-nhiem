/**
 * Sơ đồ chỗ ngồi dành cho phụ huynh (ẩn danh học sinh khác) – PLACEHOLDER, agent lớp học 3D sẽ thay thế.
 * Giữ nguyên props: { seating, studentName, height? }.
 */
import type { PortalSeating } from '../../shared/types';
import { Classroom3D } from '../components/classroom3d';
import type { Occupant } from '../components/classroom3d';

export interface PortalSeatingViewProps {
  seating: PortalSeating;
  studentName: string;
  height?: number;
}

export function PortalSeatingView({ seating, studentName, height }: PortalSeatingViewProps) {
  const occupants: Record<string, Occupant> = {};
  for (const s of seating.seats) {
    if (!s.occupied) continue;
    occupants[s.id] = s.mine
      ? { label: studentName, shortLabel: studentName.split(' ').slice(-1)[0] ?? studentName, highlighted: true }
      : { label: 'Bạn cùng lớp', shortLabel: s.initials, muted: true };
  }
  const seats = seating.seats.map((s) => ({ id: s.id, row: s.row, col: s.col, side: s.side, studentId: s.occupied ? -1 : null }));
  return (
    <Classroom3D room={seating.room} seats={seats} occupants={occupants} mode="parent" selectedSeatId={seating.mySeatId} showLabels height={height} />
  );
}

export default PortalSeatingView;
