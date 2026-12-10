import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface TooltipProps {
  content: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
  /** Phần tử kích hoạt – nên là phần tử focus được (button, a) */
  children: ReactNode;
  /** Chỉ hiện trên hover/focus (mặc định); đặt false để ẩn hẳn */
  disabled?: boolean;
}

const sideClass = {
  top: 'bottom-full left-1/2 mb-1.5 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-1.5 -translate-x-1/2',
  left: 'right-full top-1/2 mr-1.5 -translate-y-1/2',
  right: 'left-full top-1/2 ml-1.5 -translate-y-1/2',
} as const;

/**
 * Tooltip nhẹ bằng CSS (hover/focus-within), không cần thư viện định vị.
 * Dùng cho chú thích ngắn; nội dung dài nên dùng Popover/Modal.
 */
export function Tooltip({ content, side = 'top', className, children, disabled }: TooltipProps) {
  const id = useId();
  if (disabled || content === null || content === undefined || content === '') return <>{children}</>;
  return (
    <span className={cn('group/tt relative inline-flex', className)} aria-describedby={id}>
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          'pointer-events-none absolute z-50 max-w-xs rounded-md bg-fg px-2 py-1 text-xs font-normal whitespace-nowrap text-surface shadow-md',
          'opacity-0 transition-opacity duration-100 group-hover/tt:opacity-100 group-focus-within/tt:opacity-100',
          'dark:bg-surface-elevated dark:text-fg dark:ring-1 dark:ring-border',
          sideClass[side],
        )}
      >
        {content}
      </span>
    </span>
  );
}
