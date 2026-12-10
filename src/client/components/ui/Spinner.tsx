import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface SpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Nhãn cho trình đọc màn hình */
  label?: string;
  className?: string;
}

const sizes = { xs: 'size-3.5', sm: 'size-4', md: 'size-6', lg: 'size-9' } as const;

export function Spinner({ size = 'md', label = 'Đang tải…', className }: SpinnerProps) {
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center justify-center', className)}>
      <LoaderCircle className={cn('animate-spin text-brand-600', sizes[size])} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Khối loading toàn trang/khu vực, có chữ. */
export function LoadingBlock({ label = 'Đang tải dữ liệu…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-fg-muted', className)}>
      <Spinner size="lg" label={label} />
      <p className="text-sm" aria-hidden="true">
        {label}
      </p>
    </div>
  );
}
