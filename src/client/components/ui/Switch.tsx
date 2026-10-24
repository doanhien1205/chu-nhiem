import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role' | 'type'> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  size?: 'sm' | 'md';
  /** Nhãn nằm trái công tắc (mặc định phải) */
  labelLeft?: boolean;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  size = 'md',
  labelLeft,
  className,
  disabled,
  id,
  ...rest
}: SwitchProps) {
  const auto = useId();
  const switchId = id ?? `sw-${auto}`;
  const labelId = `${switchId}-label`;
  const descId = `${switchId}-desc`;

  const control = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={label !== undefined ? labelId : undefined}
      aria-describedby={description !== undefined ? descId : undefined}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
        'disabled:cursor-not-allowed disabled:opacity-60',
        size === 'sm' ? 'h-5 w-9' : 'h-6 w-11',
        checked ? 'bg-brand-600' : 'bg-border-strong',
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none inline-block rounded-full bg-white shadow-sm ring-0 transition-transform',
          size === 'sm' ? 'size-4' : 'size-5',
          checked ? (size === 'sm' ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0',
        )}
      />
    </button>
  );

  if (label === undefined && description === undefined) return control;

  const text = (
    <span className="min-w-0 text-sm">
      {label !== undefined && (
        <span id={labelId} className="block font-medium text-fg">
          {label}
        </span>
      )}
      {description !== undefined && (
        <span id={descId} className="block text-xs text-fg-muted">
          {description}
        </span>
      )}
    </span>
  );

  return (
    <div className={cn('flex items-start gap-3', labelLeft && 'justify-between')}>
      {labelLeft ? (
        <>
          {text}
          {control}
        </>
      ) : (
        <>
          {control}
          {text}
        </>
      )}
    </div>
  );
}
