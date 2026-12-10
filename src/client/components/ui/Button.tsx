import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'link';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** React 19: ref là prop thường */
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Hiển thị vòng xoay và vô hiệu hoá nút */
  loading?: boolean;
  /** Chữ thay thế khi đang loading (mặc định giữ nguyên) */
  loadingText?: ReactNode;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white shadow-xs hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-600/60 focus-visible:outline-brand-600',
  secondary:
    'bg-surface text-fg border border-border shadow-xs hover:bg-surface-muted hover:border-border-strong active:bg-surface-sunken',
  outline: 'border border-brand-600 text-brand-700 hover:bg-brand-50 active:bg-brand-100 dark:text-brand-300 dark:hover:bg-brand-950',
  ghost: 'text-fg-muted hover:bg-surface-muted hover:text-fg active:bg-surface-sunken',
  danger: 'bg-danger-600 text-white shadow-xs hover:bg-danger-700 active:bg-danger-800 disabled:bg-danger-600/60 focus-visible:outline-danger-600',
  link: 'text-brand-600 underline-offset-4 hover:underline h-auto px-0',
};

const sizes: Record<ButtonSize, string> = {
  xs: 'h-7 px-2 text-xs gap-1 rounded',
  sm: 'h-8 px-2.5 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2',
  icon: 'size-9 p-0',
  'icon-sm': 'size-8 p-0',
};

const iconSize: Record<ButtonSize, string> = {
  xs: '[&>svg]:size-3.5',
  sm: '[&>svg]:size-4',
  md: '[&>svg]:size-4',
  lg: '[&>svg]:size-5',
  icon: '[&>svg]:size-[18px]',
  'icon-sm': '[&>svg]:size-4',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  leftIcon,
  rightIcon,
  fullWidth,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const isIcon = size === 'icon' || size === 'icon-sm';
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap select-none',
        'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-70',
        variants[variant],
        sizes[size],
        iconSize[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <LoaderCircle className="animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0 [&>svg]:size-[1em]" aria-hidden="true">{leftIcon}</span>
      )}
      {isIcon ? (loading ? <span className="sr-only">{children}</span> : children) : loading && loadingText !== undefined ? loadingText : children}
      {!loading && rightIcon && (
        <span className="inline-flex shrink-0 [&>svg]:size-[1em]" aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </button>
  );
}

/** Nhóm nút sát nhau (toolbar). */
export function ButtonGroup({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="group" className={cn('inline-flex items-center gap-2', className)}>
      {children}
    </div>
  );
}
