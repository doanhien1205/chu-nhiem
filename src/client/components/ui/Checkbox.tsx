import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label?: ReactNode;
  description?: ReactNode;
  /** Trạng thái một phần (chọn tất cả) */
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  containerClassName?: string;
}

export function Checkbox({
  label,
  description,
  indeterminate,
  onCheckedChange,
  onChange,
  containerClassName,
  className,
  id,
  disabled,
  ...rest
}: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);

  const box = (
    <input
      ref={ref}
      id={id}
      type="checkbox"
      disabled={disabled}
      aria-checked={indeterminate ? 'mixed' : undefined}
      onChange={(e) => {
        onChange?.(e);
        onCheckedChange?.(e.target.checked);
      }}
      className={cn(
        'size-4 shrink-0 cursor-pointer rounded border-border-strong text-brand-600 accent-brand-600',
        'focus:ring-2 focus:ring-brand-500/40 focus:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...rest}
    />
  );

  if (label === undefined && description === undefined) return box;

  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-2.5 text-sm select-none',
        disabled && 'cursor-not-allowed opacity-60',
        containerClassName,
      )}
    >
      <span className="inline-flex h-5 items-center">{box}</span>
      <span className="min-w-0">
        {label !== undefined && <span className="font-medium text-fg">{label}</span>}
        {description !== undefined && <span className="block text-xs text-fg-muted">{description}</span>}
      </span>
    </label>
  );
}
