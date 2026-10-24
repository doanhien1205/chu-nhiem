import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from './Button';

export interface PaginationProps {
  /** Trang hiện tại (bắt đầu từ 1) */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Cho đổi kích thước trang */
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  className?: string;
  /** Số nút trang hiển thị quanh trang hiện tại (mặc định 1) */
  siblings?: number;
}

function range(a: number, b: number): number[] {
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
}

function pageItems(page: number, pages: number, siblings: number): Array<number | 'gap'> {
  if (pages <= 5 + siblings * 2) return range(1, pages);
  const left = Math.max(2, page - siblings);
  const right = Math.min(pages - 1, page + siblings);
  const items: Array<number | 'gap'> = [1];
  if (left > 2) items.push('gap');
  items.push(...range(left, right));
  if (right < pages - 1) items.push('gap');
  items.push(pages);
  return items;
}

/** Phân trang đơn giản: "1–20 / 123", nút đầu/trước/sau/cuối, số trang. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  pageSizeOptions,
  onPageSizeChange,
  className,
  siblings = 1,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), pages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);
  const go = (p: number) => {
    const next = Math.min(Math.max(1, p), pages);
    if (next !== current) onPageChange(next);
  };

  return (
    <nav className={cn('flex flex-wrap items-center justify-between gap-3 text-sm text-fg-muted', className)} aria-label="Phân trang">
      <div className="flex items-center gap-3">
        <span className="tabular-nums">
          {from.toLocaleString('vi-VN')}–{to.toLocaleString('vi-VN')} / {total.toLocaleString('vi-VN')}
        </span>
        {pageSizeOptions && onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only sm:not-sr-only">Mỗi trang</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
              aria-label="Số dòng mỗi trang"
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button size="icon-sm" variant="ghost" onClick={() => go(1)} disabled={current === 1} aria-label="Trang đầu">
          <ChevronsLeft />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => go(current - 1)} disabled={current === 1} aria-label="Trang trước">
          <ChevronLeft />
        </Button>
        {pageItems(current, pages, siblings).map((it, i) =>
          it === 'gap' ? (
            <span key={`gap-${i}`} className="px-1 text-fg-subtle" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={it}
              type="button"
              onClick={() => go(it)}
              aria-current={it === current ? 'page' : undefined}
              aria-label={`Trang ${it}`}
              className={cn(
                'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm tabular-nums transition-colors',
                it === current ? 'bg-brand-600 font-semibold text-white' : 'text-fg hover:bg-surface-muted',
              )}
            >
              {it}
            </button>
          ),
        )}
        <Button size="icon-sm" variant="ghost" onClick={() => go(current + 1)} disabled={current === pages} aria-label="Trang sau">
          <ChevronRight />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={() => go(pages)} disabled={current === pages} aria-label="Trang cuối">
          <ChevronsRight />
        </Button>
      </div>
    </nav>
  );
}

/** Cắt mảng theo trang. */
export function paginate<T>(items: ReadonlyArray<T>, page: number, pageSize: number): T[] {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
