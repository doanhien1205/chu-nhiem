/**
 * Mô phỏng lớp học 3D (Three.js) – PLACEHOLDER: hiện đang vẽ sơ đồ 2D đơn giản.
 * Agent phụ trách lớp học 3D sẽ thay thế toàn bộ file này bằng bản Three.js (giữ nguyên props trong ./types.ts).
 */
import { cn } from '../../lib/cn';
import type { Classroom3DProps } from './types';

export function Classroom3D({ room, seats, occupants, selectedSeatId, onSelectSeat, className, height = 520 }: Classroom3DProps) {
  const cols = room.cols * (room.deskType === 'double' ? 2 : 1);
  return (
    <div className={cn('rounded-xl border border-border bg-surface-sunken p-4', className)} style={{ minHeight: height }}>
      <div className="mb-3 rounded bg-brand-700 py-1 text-center text-xs font-semibold text-white">BẢNG</div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {seats.map((s) => {
          const o = occupants[s.id];
          const selected = selectedSeatId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSeat?.(selected ? null : s.id)}
              className={cn(
                'truncate rounded border px-1 py-2 text-[11px]',
                o ? 'bg-surface text-fg' : 'bg-surface-muted text-fg-subtle',
                o?.highlighted && 'ring-2 ring-brand-500',
                selected && 'border-brand-600',
              )}
              title={o?.label ?? 'Trống'}
            >
              {o?.shortLabel ?? o?.label ?? '—'}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Classroom3D;
