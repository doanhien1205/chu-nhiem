import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface FieldProps {
  /** Nhãn hiển thị phía trên */
  label?: ReactNode;
  /** Gợi ý dưới ô nhập */
  hint?: ReactNode;
  /** Thông báo lỗi (thay thế hint khi có) */
  error?: ReactNode;
  required?: boolean;
  /** id của phần tử nhập liệu – tự sinh nếu không truyền */
  htmlFor?: string;
  className?: string;
  /** Nhãn nằm ngang (nhãn trái, ô phải) */
  inline?: boolean;
  children: ReactNode | ((ids: FieldIds) => ReactNode);
}

export interface FieldIds {
  id: string;
  describedBy: string | undefined;
  hintId: string;
  errorId: string;
  invalid: boolean;
}

/** Sinh id + aria cho một trường nhập liệu. */
export function useFieldIds(explicitId?: string, hasHint?: boolean, hasError?: boolean): FieldIds {
  const auto = useId();
  const id = explicitId ?? `f-${auto}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-err`;
  const describedBy = [hasError ? errorId : null, hasHint ? hintId : null].filter(Boolean).join(' ') || undefined;
  return { id, hintId, errorId, describedBy, invalid: !!hasError };
}

/**
 * Khung nhãn/gợi ý/lỗi dùng chung cho mọi ô nhập.
 * Dùng dạng render-prop để nhận id: `<Field label="Tên">{({id, describedBy}) => <input id={id} aria-describedby={describedBy} />}</Field>`
 */
export function Field({ label, hint, error, required, htmlFor, className, inline, children }: FieldProps) {
  const ids = useFieldIds(htmlFor, !!hint, !!error);
  return (
    <div className={cn(inline ? 'flex items-start gap-3' : 'flex flex-col gap-1', className)}>
      {label !== undefined && (
        <label
          htmlFor={ids.id}
          className={cn('text-sm font-medium text-fg', inline && 'w-40 shrink-0 pt-2')}
        >
          {label}
          {required && (
            <span className="ml-0.5 text-danger-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className={cn('flex min-w-0 flex-col gap-1', inline && 'flex-1')}>
        {typeof children === 'function' ? children(ids) : children}
        {error ? (
          <p id={ids.errorId} role="alert" className="text-xs text-danger-600">
            {error}
          </p>
        ) : hint ? (
          <p id={ids.hintId} className="text-xs text-fg-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Class dùng chung cho các ô nhập (input/select/textarea). */
export const controlClass =
  'w-full rounded-md border border-border bg-surface px-3 text-sm text-fg shadow-xs placeholder:text-fg-subtle ' +
  'transition-colors hover:border-border-strong focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-fg-muted ' +
  'aria-[invalid=true]:border-danger-500 aria-[invalid=true]:focus:ring-danger-500/30';

export const controlSize = {
  sm: 'h-8 text-[13px]',
  md: 'h-9',
  lg: 'h-11 text-base',
} as const;

export type ControlSize = keyof typeof controlSize;
