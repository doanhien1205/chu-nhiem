import { cn } from '../../lib/cn';

export interface SkeletonProps {
  className?: string;
  /** Hình tròn (avatar) */
  circle?: boolean;
}

/** Khối xám nhấp nháy giữ chỗ khi đang tải. */
export function Skeleton({ className, circle }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse bg-surface-sunken dark:bg-surface-elevated', circle ? 'rounded-full' : 'rounded-md', className)}
    />
  );
}

/** Nhiều dòng chữ giữ chỗ. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

/** Bảng giữ chỗ. */
export function SkeletonTable({ rows = 6, cols = 5, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-lg border border-border', className)} aria-hidden="true">
      <div className="flex gap-3 border-b border-border bg-surface-muted px-4 py-2.5">
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className="h-3.5 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-3 border-b border-border px-4 py-3 last:border-b-0">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn('h-3.5 flex-1', c === 0 && 'max-w-32')} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Thẻ số liệu giữ chỗ. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-lg border border-border bg-surface p-4', className)} aria-hidden="true">
      <Skeleton className="mb-3 h-3 w-24" />
      <Skeleton className="h-7 w-16" />
    </div>
  );
}
