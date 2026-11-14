/**
 * Sơ đồ lớp 2D (nhìn từ trên, bảng ở trên): cùng ngữ nghĩa trạng thái với bản 3D.
 * Dùng làm phương án dự phòng khi không có WebGL, cho bản in và cho trình sắp xếp kéo-thả (`renderSeat`).
 */
import type { CSSProperties, ReactNode } from 'react';
import { Cake, Check, DoorOpen } from 'lucide-react';
import type { Seat } from '../../../shared/types';
import { cn } from '../../lib/cn';
import { isAbsent, occupantShortLabel, occupantTooltip } from './status';
import type { Classroom3DProps, Occupant } from './types';

export interface SeatRenderState {
  selected: boolean;
  occupant: Occupant | undefined;
}

export interface Classroom2DProps extends Classroom3DProps {
  /** Cho phép tương tác chỉnh sửa (ô có con trỏ kéo) – chỉ ảnh hưởng giao diện, logic do `renderSeat` đảm nhiệm */
  editable?: boolean;
  /** Tự vẽ nội dung một chỗ (vd ô kéo-thả); mặc định là nút hiển thị trạng thái */
  renderSeat?: (seat: Seat, state: SeatRenderState) => ReactNode;
  /** Lớp CSS bổ sung cho từng bàn/chỗ (vd tô màu theo tổ) */
  seatClassName?: (seat: Seat) => string | undefined;
  /** Kiểu nén cho bản in */
  compact?: boolean;
}

/** Lớp CSS trạng thái của một ô chỗ ngồi (dùng chung cho ô mặc định và ô kéo-thả) */
export function seatStateClass(o: Occupant | undefined, selected: boolean): string {
  return cn(
    'relative flex min-w-0 flex-1 flex-col items-center justify-center rounded-md border px-1 text-center transition-colors',
    !o && 'border-dashed border-border-strong/70 bg-surface/60 text-fg-subtle',
    o && !isAbsent(o) && !o.muted && 'border-border bg-surface text-fg',
    o?.muted && 'border-border bg-surface-muted text-fg-subtle',
    o?.status === 'absent_excused' && 'border-dashed border-fg-subtle bg-surface-muted text-fg-subtle',
    o?.status === 'absent_unexcused' && 'border-dashed border-orange-500 bg-orange-50 text-orange-800 dark:bg-orange-950/30 dark:text-orange-200',
    o && !isAbsent(o) && o.alert === 'danger' && 'ring-2 ring-danger-500/80',
    o && !isAbsent(o) && o.alert === 'warning' && 'ring-2 ring-warning-500/80',
    o?.highlighted && 'border-brand-500 bg-brand-50 font-semibold text-brand-800 ring-2 ring-brand-500 dark:bg-brand-950 dark:text-brand-100',
    selected && 'border-sky-500 outline-2 outline-offset-1 outline-sky-500',
  );
}

/** Biểu tượng nhỏ: đã check-in, sinh nhật */
export function SeatBadges({ occupant }: { occupant: Occupant | undefined }) {
  if (!occupant || isAbsent(occupant)) return null;
  if (!occupant.checkedIn && !occupant.birthday) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 flex gap-0.5">
      {occupant.checkedIn && (
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-success-600 text-white shadow-xs" title="Đã check-in">
          <Check className="size-3" aria-hidden="true" />
        </span>
      )}
      {occupant.birthday && (
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-pink-500 text-white shadow-xs" title="Sinh nhật hôm nay">
          <Cake className="size-2.5" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}

function DefaultSeat({
  seat,
  occupant,
  selected,
  mode,
  showLabels,
  onSelect,
  compact,
}: {
  seat: Seat;
  occupant: Occupant | undefined;
  selected: boolean;
  mode: 'teacher' | 'parent';
  showLabels: boolean;
  onSelect?: (id: string | null) => void;
  compact?: boolean;
}) {
  const label = occupant ? occupantShortLabel(occupant) : 'Trống';
  const title = occupant ? occupantTooltip(occupant, mode) : `Chỗ trống (${seat.id})`;
  const content = (
    <>
      <span className={cn('block w-full truncate leading-tight', compact ? 'text-[10px]' : 'text-[12px]', occupant && isAbsent(occupant) && 'line-through')}>
        {showLabels || !occupant ? label : occupant.muted ? '' : '•'}
      </span>
      <SeatBadges occupant={occupant} />
    </>
  );
  const cls = cn(seatStateClass(occupant, selected), compact ? 'h-9' : 'h-12');
  if (!onSelect) {
    return (
      <div className={cls} title={title}>
        {content}
      </div>
    );
  }
  return (
    <button type="button" className={cn(cls, 'cursor-pointer hover:border-brand-400')} title={title} aria-pressed={selected} onClick={() => onSelect(selected ? null : seat.id)}>
      {content}
    </button>
  );
}

export function Classroom2D({
  room,
  seats,
  occupants,
  mode,
  selectedSeatId = null,
  onSelectSeat,
  showLabels = true,
  className,
  height,
  editable,
  renderSeat,
  seatClassName,
  compact,
}: Classroom2DProps) {
  const aisles = new Set(room.aisles);
  const seatsPerDesk = room.deskType === 'double' ? 2 : 1;
  const template = Array.from({ length: room.cols }, (_, c) =>
    `minmax(${seatsPerDesk * (compact ? 3.2 : 4)}rem, ${seatsPerDesk}fr)` + (aisles.has(c) && c < room.cols - 1 ? ` ${compact ? '0.75rem' : '1.5rem'}` : ''),
  ).join(' ');
  const byDesk = new Map<string, Seat[]>();
  for (const s of seats) {
    const k = `${s.row}-${s.col}`;
    const list = byDesk.get(k) ?? [];
    list.push(s);
    byDesk.set(k, list);
  }
  for (const list of byDesk.values()) list.sort((a, b) => a.side - b.side);

  const colStart = (c: number): number => {
    let idx = 1;
    for (let i = 0; i < c; i++) idx += aisles.has(i) && i < room.cols - 1 ? 2 : 1;
    return idx;
  };
  const doorLeft = room.door.endsWith('left');
  const doorFront = room.door.startsWith('front');
  const windowLeft = room.windowsSide === 'left' || room.windowsSide === 'both';
  const windowRight = room.windowsSide === 'right' || room.windowsSide === 'both';
  const teacherJustify = room.teacherDesk === 'left' ? 'justify-start' : room.teacherDesk === 'right' ? 'justify-end' : 'justify-center';
  const style: CSSProperties | undefined = height ? { minHeight: height } : undefined;

  const door = (
    <div className={cn('flex', doorLeft ? 'justify-start' : 'justify-end')}>
      <span className="inline-flex items-center gap-1 rounded border border-amber-700/50 bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
        <DoorOpen className="size-3" aria-hidden="true" /> Cửa ra vào
      </span>
    </div>
  );

  return (
    <div className={cn('overflow-x-auto rounded-xl border border-border bg-surface-sunken scrollbar-thin', className)} style={style}>
      <div className={cn('relative min-w-fit', compact ? 'p-3' : 'p-4 sm:p-5')}>
        {windowLeft && <div className="absolute inset-y-6 left-1 w-1 rounded bg-sky-300/80" title="Cửa sổ" aria-hidden="true" />}
        {windowRight && <div className="absolute inset-y-6 right-1 w-1 rounded bg-sky-300/80" title="Cửa sổ" aria-hidden="true" />}
        {doorFront && <div className="mb-1">{door}</div>}
        <div className="mx-auto mb-2 w-3/5 min-w-48 rounded-md border-4 border-amber-800/70 bg-emerald-900 py-1.5 text-center text-xs font-semibold tracking-widest text-emerald-50">
          BẢNG
        </div>
        <div className={cn('mb-4 flex', teacherJustify)}>
          <div className="rounded-md border border-amber-900/30 bg-amber-700/80 px-4 py-1 text-[11px] font-medium text-white">Bàn giáo viên</div>
        </div>
        <div className="grid gap-x-3 gap-y-2.5" style={{ gridTemplateColumns: template }} role="grid" aria-label="Sơ đồ chỗ ngồi">
          {Array.from({ length: room.rows }, (_, r) =>
            Array.from({ length: room.cols }, (_, c) => {
              const list = byDesk.get(`${r}-${c}`) ?? [];
              return (
                <div
                  key={`${r}-${c}`}
                  role="row"
                  className="flex gap-1 rounded-lg border border-amber-900/15 bg-amber-200/40 p-1 dark:bg-amber-900/20"
                  style={{ gridRow: r + 1, gridColumn: colStart(c) }}
                  aria-label={`Hàng ${r + 1}, bàn ${c + 1}`}
                >
                  {list.map((s) => {
                    const occupant = occupants[s.id];
                    const selected = selectedSeatId === s.id;
                    return (
                      <div key={s.id} role="gridcell" className={cn('flex min-w-0 flex-1 rounded-md', seatClassName?.(s), editable && 'touch-none')}>
                        {renderSeat ? (
                          renderSeat(s, { selected, occupant })
                        ) : (
                          <DefaultSeat seat={s} occupant={occupant} selected={selected} mode={mode} showLabels={showLabels} onSelect={onSelectSeat} compact={compact} />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }),
          )}
        </div>
        {!doorFront && <div className="mt-3">{door}</div>}
      </div>
    </div>
  );
}

export default Classroom2D;
