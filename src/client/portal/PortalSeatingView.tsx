/**
 * Sơ đồ chỗ ngồi dành cho phụ huynh (docs/DESIGN.md mục 9.5): con mình được làm nổi bật kèm tên,
 * học sinh khác ẩn danh (chỉ chữ cái đầu, nhân vật mờ). Chuyển được giữa 3D và 2D.
 */
import { useMemo, useState } from 'react';
import { Box, LayoutGrid, MapPin } from 'lucide-react';
import type { PortalSeating, Seat } from '../../shared/types';
import { Classroom2D, Classroom3D, describeSeat, type Occupant } from '../components/classroom3d';
import { ButtonGroup, Button } from '../components/ui/Button';
import { formatDateTime } from '../lib/format';

export interface PortalSeatingViewProps {
  seating: PortalSeating;
  studentName: string;
  height?: number;
}

const lastName = (full: string): string => full.trim().split(/\s+/).slice(-1)[0] ?? full;

export function PortalSeatingView({ seating, studentName, height }: PortalSeatingViewProps) {
  const [view, setView] = useState<'3d' | '2d'>('3d');
  const { seats, occupants } = useMemo(() => {
    const occ: Record<string, Occupant> = {};
    const list: Seat[] = seating.seats.map((s) => ({ id: s.id, row: s.row, col: s.col, side: s.side, studentId: s.occupied ? -1 : null }));
    for (const s of seating.seats) {
      if (!s.occupied && !s.mine) continue;
      occ[s.id] = s.mine
        ? { label: studentName, shortLabel: lastName(studentName), highlighted: true }
        : { label: s.initials || '?', shortLabel: s.initials || '?', muted: true };
    }
    return { seats: list, occupants: occ };
  }, [seating, studentName]);

  const mySeat = seating.mySeatId ? seating.seats.find((s) => s.id === seating.mySeatId) : undefined;
  const h = height ?? (typeof window !== 'undefined' && window.innerWidth < 640 ? 360 : 460);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-start gap-1.5 text-sm text-fg">
          <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
          {mySeat ? (
            <span>
              Con bạn ngồi <strong>{describeSeat(mySeat, seating.room)}</strong>, tính từ bảng và từ trái sang (nhìn lên bảng).
            </span>
          ) : (
            <span>Con bạn chưa được xếp chỗ trong sơ đồ hiện tại.</span>
          )}
        </p>
        <ButtonGroup>
          <Button size="xs" variant={view === '3d' ? 'primary' : 'secondary'} leftIcon={<Box />} onClick={() => setView('3d')} aria-pressed={view === '3d'}>
            3D
          </Button>
          <Button size="xs" variant={view === '2d' ? 'primary' : 'secondary'} leftIcon={<LayoutGrid />} onClick={() => setView('2d')} aria-pressed={view === '2d'}>
            2D
          </Button>
        </ButtonGroup>
      </div>
      {view === '3d' ? (
        <Classroom3D room={seating.room} seats={seats} occupants={occupants} mode="parent" cameraPreset="orbit" showLabels height={h} />
      ) : (
        <Classroom2D room={seating.room} seats={seats} occupants={occupants} mode="parent" showLabels />
      )}
      <p className="text-xs text-fg-muted">
        {seating.layoutName} · cập nhật {formatDateTime(seating.updatedAt)}. Bạn cùng lớp được hiển thị bằng chữ cái đầu tên.
      </p>
    </div>
  );
}

export default PortalSeatingView;
