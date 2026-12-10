import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { controlClass, controlSize, Field, useFieldIds, type ControlSize } from './Field';

export interface DateInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value' | 'onChange' | 'type' | 'min' | 'max'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: ControlSize;
  /** 'YYYY-MM-DD' hoặc null/'' */
  value: string | null | undefined;
  /** Trả 'YYYY-MM-DD' hoặc null khi xoá */
  onValueChange: (iso: string | null) => void;
  min?: string;
  max?: string;
  containerClassName?: string;
  inline?: boolean;
}

/** Ô chọn ngày (native) – giá trị ISO 'YYYY-MM-DD'; trình duyệt tự hiển thị dd/mm/yyyy theo ngôn ngữ máy. */
export function DateInput({
  label,
  hint,
  error,
  size = 'md',
  value,
  onValueChange,
  min,
  max,
  containerClassName,
  inline,
  className,
  id,
  required,
  ...rest
}: DateInputProps) {
  const ids = useFieldIds(id, !!hint, !!error);
  const control = (
    <input
      id={ids.id}
      type="date"
      lang="vi"
      value={value ?? ''}
      min={min}
      max={max}
      aria-invalid={ids.invalid || undefined}
      aria-describedby={ids.describedBy}
      aria-required={required || undefined}
      required={required}
      onChange={(e) => onValueChange(e.target.value ? e.target.value : null)}
      className={cn(controlClass, controlSize[size], 'tabular-nums', className)}
      {...rest}
    />
  );
  if (label === undefined && hint === undefined && error === undefined) return control;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={ids.id} className={containerClassName} inline={inline}>
      {control}
    </Field>
  );
}
