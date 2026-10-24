import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { EmptyState } from './EmptyState';
import { SkeletonTable } from './Skeleton';

// ---------------------------------------------------------------------
// Nguyên thuỷ: Table / Thead / Tbody / Tr / Th / Td – tự ghép khi cần
// ---------------------------------------------------------------------

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Header dính khi cuộn trong wrapper (mặc định true) */
  stickyHeader?: boolean;
  /** Tô xen kẽ hàng */
  zebra?: boolean;
  /** Ô nhỏ gọn */
  dense?: boolean;
  /** Chiều cao tối đa của wrapper (vd 'max-h-[70vh]') – để cuộn dọc với header dính */
  wrapperClassName?: string;
  /** Không bọc border/rounded (dùng trong Card flush) */
  bare?: boolean;
}

export function Table({ stickyHeader = true, zebra, dense, wrapperClassName, bare, className, children, ...rest }: TableProps) {
  return (
    <div
      className={cn(
        'relative w-full overflow-auto scrollbar-thin',
        !bare && 'rounded-lg border border-border bg-surface',
        wrapperClassName,
      )}
    >
      <table
        className={cn(
          'w-full border-collapse text-left text-sm',
          stickyHeader && '[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10',
          zebra && '[&_tbody_tr:nth-child(even)]:bg-surface-muted/60',
          dense ? '[&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1.5 text-[13px]' : '[&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2.5',
          className,
        )}
        {...rest}
      >
        {children}
      </table>
    </div>
  );
}

export function Thead({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('bg-surface-muted text-xs font-semibold tracking-wide text-fg-muted uppercase', className)} {...rest} />;
}

export function Tbody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y divide-border', className)} {...rest} />;
}

export function Tfoot({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tfoot className={cn('border-t border-border bg-surface-muted font-medium', className)} {...rest} />;
}

export interface TrProps extends HTMLAttributes<HTMLTableRowElement> {
  /** Hàng bấm được */
  clickable?: boolean;
  selected?: boolean;
}

export function Tr({ clickable, selected, className, ...rest }: TrProps) {
  return (
    <tr
      className={cn(
        'transition-colors',
        clickable && 'cursor-pointer hover:bg-brand-50/60 dark:hover:bg-brand-950/40',
        selected && 'bg-brand-50 dark:bg-brand-950/60',
        className,
      )}
      {...rest}
    />
  );
}

export type Align = 'left' | 'center' | 'right';
const alignClass: Record<Align, string> = { left: 'text-left', center: 'text-center', right: 'text-right' };

export interface ThProps extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: Align;
  /** Cột số: tabular-nums + căn phải */
  numeric?: boolean;
}

export function Th({ align = 'left', numeric, className, ...rest }: ThProps) {
  return (
    <th
      scope="col"
      className={cn('border-b border-border bg-surface-muted whitespace-nowrap', alignClass[numeric ? 'right' : align], numeric && 'tabular-nums', className)}
      {...rest}
    />
  );
}

export interface TdProps extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: Align;
  numeric?: boolean;
  /** Không xuống dòng */
  nowrap?: boolean;
  muted?: boolean;
}

export function Td({ align = 'left', numeric, nowrap, muted, className, ...rest }: TdProps) {
  return (
    <td
      className={cn(
        'align-middle',
        alignClass[numeric ? 'right' : align],
        numeric && 'tabular-nums',
        nowrap && 'whitespace-nowrap',
        muted && 'text-fg-muted',
        className,
      )}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------
// DataTable: khai báo cột, tự render loading/empty
// ---------------------------------------------------------------------

export interface Column<T> {
  /** Khoá duy nhất của cột */
  key: string;
  header: ReactNode;
  /** Render ô; mặc định lấy row[key] nếu key là thuộc tính */
  cell?: (row: T, index: number) => ReactNode;
  align?: Align;
  numeric?: boolean;
  width?: string | number;
  className?: string;
  headerClassName?: string;
  nowrap?: boolean;
  /** Ẩn trên màn hình hẹp */
  hideBelow?: 'sm' | 'md' | 'lg';
}

export interface DataTableProps<T> extends Omit<TableProps, 'children'> {
  columns: ReadonlyArray<Column<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T, index: number) => string | number;
  loading?: boolean;
  /** Số hàng skeleton khi loading */
  skeletonRows?: number;
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
  emptyIcon?: ReactNode;
  onRowClick?: (row: T, index: number) => void;
  isRowSelected?: (row: T, index: number) => boolean;
  rowClassName?: (row: T, index: number) => string | undefined;
  /** Hàng tổng/chân bảng */
  footer?: ReactNode;
  caption?: ReactNode;
}

const hideClass = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' } as const;

function defaultCell<T>(row: T, key: string): ReactNode {
  const v = (row as Record<string, unknown>)[key];
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  return String(v);
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  skeletonRows = 6,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription,
  emptyAction,
  emptyIcon,
  onRowClick,
  isRowSelected,
  rowClassName,
  footer,
  caption,
  ...tableProps
}: DataTableProps<T>) {
  if (loading && rows.length === 0) return <SkeletonTable rows={skeletonRows} cols={Math.min(columns.length, 6)} />;
  if (!loading && rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface">
        <EmptyState size="sm" icon={emptyIcon} title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }
  return (
    <Table {...tableProps}>
      {caption && <caption className="sr-only">{caption}</caption>}
      <Thead>
        <tr>
          {columns.map((c) => (
            <Th
              key={c.key}
              align={c.align}
              numeric={c.numeric}
              style={c.width !== undefined ? { width: c.width } : undefined}
              className={cn(c.hideBelow && hideClass[c.hideBelow], c.headerClassName)}
            >
              {c.header}
            </Th>
          ))}
        </tr>
      </Thead>
      <Tbody className={cn(loading && 'opacity-60')} aria-busy={loading || undefined}>
        {rows.map((row, i) => (
          <Tr
            key={rowKey(row, i)}
            clickable={!!onRowClick}
            selected={isRowSelected?.(row, i)}
            onClick={onRowClick ? () => onRowClick(row, i) : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onKeyDown={
              onRowClick
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onRowClick(row, i);
                    }
                  }
                : undefined
            }
            className={rowClassName?.(row, i)}
          >
            {columns.map((c) => (
              <Td
                key={c.key}
                align={c.align}
                numeric={c.numeric}
                nowrap={c.nowrap}
                className={cn(c.hideBelow && hideClass[c.hideBelow], c.className)}
              >
                {c.cell ? c.cell(row, i) : defaultCell(row, c.key)}
              </Td>
            ))}
          </Tr>
        ))}
      </Tbody>
      {footer && <Tfoot>{footer}</Tfoot>}
    </Table>
  );
}
