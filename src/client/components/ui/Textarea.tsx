import type { ReactNode, TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { controlClass, Field, useFieldIds } from './Field';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  containerClassName?: string;
  inline?: boolean;
  /** Hiện bộ đếm ký tự khi có maxLength */
  showCount?: boolean;
}

export function Textarea({
  label,
  hint,
  error,
  containerClassName,
  inline,
  showCount,
  className,
  id,
  required,
  rows = 3,
  maxLength,
  value,
  ...rest
}: TextareaProps) {
  const ids = useFieldIds(id, !!hint, !!error);
  const len = typeof value === 'string' ? value.length : undefined;
  const control = (
    <div className="relative">
      <textarea
        id={ids.id}
        rows={rows}
        maxLength={maxLength}
        value={value}
        aria-invalid={ids.invalid || undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        required={required}
        className={cn(controlClass, 'min-h-[2.25rem] resize-y py-2 leading-relaxed', className)}
        {...rest}
      />
      {showCount && maxLength !== undefined && len !== undefined && (
        <span className="pointer-events-none absolute right-2 bottom-1.5 text-[11px] text-fg-subtle tabular-nums" aria-hidden="true">
          {len}/{maxLength}
        </span>
      )}
    </div>
  );
  if (label === undefined && hint === undefined && error === undefined) return control;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={ids.id} className={containerClassName} inline={inline}>
      {control}
    </Field>
  );
}
