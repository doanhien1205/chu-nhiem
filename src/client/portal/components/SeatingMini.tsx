import type { PortalSeating } from '../../../shared/types';
import { cn } from '../../lib/cn';

type PortalSeat = PortalSeating['seats'][number];

/** Mô tả vị trí chỗ ngồi của con bằng lời: "Hàng 2 từ bảng xuống, bàn 3 từ trái sang, ghế bên phải". */
export function describeMySeat(seating: PortalSeating): string | null {
  const mine = seating.seats.find((s) => s.mine);
  if (!mine) return null;
  const parts = [`Hàng ${mine.row + 1} từ bảng xuống`, `bàn ${mine.col + 1} từ trái sang`];
  if (seating.room.deskType === 'double') parts.push(mine.side === 0 ? 'ghế bên trái' : 'ghế bên phải');
  return parts.join(', ');
}

export interface SeatingMiniProps {
  seating: PortalSeating;
  /** Thu nhỏ (thẻ tổng quan): ghế bé, không nhãn hàng/bàn */
  compact?: boolean;
  className?: string;
}

/**
 * Sơ đồ chỗ ngồi 2D nhìn từ trên xuống: bảng ở trên, bàn GV, lối đi, cửa sổ/cửa ra vào.
 * Chỗ của con tô màu thương hiệu; bạn cùng lớp chỉ là ô xám (ẩn danh); ô trống viền đứt.
 */
export function SeatingMini({ seating, compact, className }: SeatingMiniProps) {
  const { room, seats } = seating;
  const byDesk = new Map<string, PortalSeat[]>();
  for (const s of seats) {
    const k = `${s.row}-${s.col}`;
    const list = byDesk.get(k);
    if (list) list.push(s);
    else byDesk.set(k, [s]);
  }
  const seatsPerDesk = room.deskType === 'double' ? 2 : 1;
  const aisles = new Set(room.aisles.filter((a) => a < room.cols - 1));
  // cột lưới: mỗi bàn một cột, thêm cột hẹp cho lối đi sau cột có trong `aisles`
  const columns: Array<{ kind: 'desk'; col: number } | { kind: 'aisle' }> = [];
  for (let c = 0; c < room.cols; c++) {
    columns.push({ kind: 'desk', col: c });
    if (aisles.has(c)) columns.push({ kind: 'aisle' });
  }
  const template = columns.map((c) => (c.kind === 'desk' ? 'minmax(0,1fr)' : compact ? '6px' : '12px')).join(' ');
  const seatBox = compact ? 'h-3.5 rounded-[3px] text-[7px]' : 'h-7 rounded-md text-[11px] sm:h-8';
  const showWindows = room.windowsSide !== 'none';
  const windowLeft = room.windowsSide === 'left' || room.windowsSide === 'both';
  const windowRight = room.windowsSide === 'right' || room.windowsSide === 'both';
  const doorTop = room.door.startsWith('front');
  const doorLeft = room.door.endsWith('left');

  const doorLabel = (
    <span className={cn('rounded-sm bg-warning-100 px-1 text-warning-800 dark:bg-warning-800/40 dark:text-warning-100', compact ? 'text-[7px]' : 'text-[10px]')}>
      Cửa
    </span>
  );

  return (
    <div
      className={cn('rounded-lg border border-border bg-surface-muted', compact ? 'p-2' : 'p-3 sm:p-4', className)}
      role="img"
      aria-label={describeMySeat(seating) ?? 'Sơ đồ chỗ ngồi của lớp'}
    >
      {/* Bảng + bàn GV */}
      <div className={cn('flex flex-col items-stretch', compact ? 'gap-1' : 'gap-1.5')}>
        <div
          className={cn(
            'mx-auto flex w-3/4 items-center justify-center rounded-sm bg-success-700 font-medium text-white',
            compact ? 'h-2 text-[7px]' : 'h-5 text-[11px]',
          )}
        >
          {!compact && 'Bảng'}
        </div>
        <div
          className={cn(
            'flex items-center',
            room.teacherDesk === 'left' ? 'justify-start' : room.teacherDesk === 'right' ? 'justify-end' : 'justify-center',
          )}
        >
          <div
            className={cn(
              'flex items-center justify-center rounded-sm border border-border-strong bg-surface text-fg-muted',
              compact ? 'h-2.5 w-8 text-[6px]' : 'h-5 w-16 text-[10px]',
            )}
          >
            {!compact && 'Bàn GV'}
          </div>
        </div>
      </div>

      {/* Lưới bàn ghế + cửa sổ hai bên */}
      <div className={cn('flex items-stretch', compact ? 'mt-1.5 gap-1' : 'mt-3 gap-2')}>
        {showWindows && windowLeft && <SideLabel compact={compact} label="Cửa sổ" />}
        <div className="min-w-0 flex-1">
          <div className={cn('flex items-center justify-between', compact ? 'mb-0.5 h-2.5' : 'mb-1 h-4')}>
            <span>{doorTop && doorLeft && doorLabel}</span>
            <span>{doorTop && !doorLeft && doorLabel}</span>
          </div>
          <div className={cn('grid', compact ? 'gap-y-1 gap-x-1' : 'gap-y-2 gap-x-1.5')} style={{ gridTemplateColumns: template }}>
            {Array.from({ length: room.rows }, (_, r) =>
              columns.map((c, ci) => {
                if (c.kind === 'aisle') return <div key={`a-${r}-${ci}`} aria-hidden="true" />;
                const deskSeats = byDesk.get(`${r}-${c.col}`) ?? [];
                return (
                  <div
                    key={`d-${r}-${c.col}`}
                    className={cn('grid rounded-md bg-surface ring-1 ring-border', compact ? 'gap-px p-px' : 'gap-0.5 p-0.5')}
                    style={{ gridTemplateColumns: `repeat(${seatsPerDesk}, minmax(0,1fr))` }}
                  >
                    {Array.from({ length: seatsPerDesk }, (_, side) => {
                      const seat = deskSeats.find((s) => s.side === side);
                      return <SeatBox key={side} seat={seat} className={seatBox} compact={compact} />;
                    })}
                  </div>
                );
              }),
            )}
          </div>
          <div className={cn('flex items-center justify-between', compact ? 'mt-0.5 h-2.5' : 'mt-1 h-4')}>
            <span>{!doorTop && doorLeft && doorLabel}</span>
            <span>{!doorTop && !doorLeft && doorLabel}</span>
          </div>
        </div>
        {showWindows && windowRight && <SideLabel compact={compact} label="Cửa sổ" />}
      </div>

      {!compact && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted" aria-hidden="true">
          <li className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-sm bg-brand-600" /> Chỗ của con
          </li>
          <li className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-sm bg-surface-sunken ring-1 ring-border-strong dark:bg-surface-elevated" /> Bạn cùng lớp
          </li>
          <li className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-sm border border-dashed border-border-strong" /> Chỗ trống
          </li>
        </ul>
      )}
    </div>
  );
}

function SideLabel({ label, compact }: { label: string; compact?: boolean }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-sm bg-info-50 text-info-800 dark:bg-info-800/30 dark:text-info-100',
        compact ? 'w-2' : 'w-5',
      )}
      aria-hidden="true"
    >
      {!compact && <span className="text-[10px] [writing-mode:vertical-rl]">{label}</span>}
    </div>
  );
}

function SeatBox({ seat, className, compact }: { seat: PortalSeat | undefined; className: string; compact?: boolean }) {
  if (!seat || !seat.occupied) {
    return <span className={cn('block border border-dashed border-border-strong', className)} aria-hidden="true" />;
  }
  if (seat.mine) {
    return (
      <span className={cn('flex items-center justify-center bg-brand-600 font-semibold text-white shadow-xs', className)} title="Chỗ của con">
        {!compact && (seat.initials || '★')}
      </span>
    );
  }
  return (
    <span className={cn('flex items-center justify-center bg-surface-sunken text-fg-subtle ring-1 ring-inset ring-border dark:bg-surface-elevated', className)}>
      {!compact && seat.initials}
    </span>
  );
}
