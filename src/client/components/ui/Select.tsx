import type { ReactNode, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { controlClass, controlSize, Field, useFieldIds, type ControlSize } from './Field';

export interface SelectOption<V extends string | number = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps<V extends string | number = string>
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'value' | 'onChange'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: ControlSize;
  options: ReadonlyArray<SelectOption<V>>;
  value: V | '' | null | undefined;
  /** Nhận giá trị đã ép kiểu (number nếu option là number) */
  onValueChange?: (value: V | '') => void;
  /** Dòng đầu "— Chọn —" */
  placeholder?: string;
  containerClassName?: string;
  inline?: boolean;
}

export function Select<V extends string | number = string>({
  label,
  hint,
  error,
  size = 'md',
  options,
  value,
  onValueChange,
  placeholder,
  containerClassName,
  inline,
  className,
  id,
  required,
  ...rest
}: SelectProps<V>) {
  const ids = useFieldIds(id, !!hint, !!error);
  const isNumeric = options.some((o) => typeof o.value === 'number');
  const control = (
    <div className="relative flex items-center">
      <select
        id={ids.id}
        value={value === null || value === undefined ? '' : String(value)}
        aria-invalid={ids.invalid || undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        required={required}
        onChange={(e) => {
          const raw = e.target.value;
          if (!onValueChange) return;
          if (raw === '') onValueChange('');
          else onValueChange((isNumeric ? Number(raw) : raw) as V);
        }}
        className={cn(controlClass, controlSize[size], 'appearance-none pr-9', className)}
        {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)} disabled={o.disabled}>
            {typeof o.label === 'string' || typeof o.label === 'number' ? o.label : String(o.value)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-fg-subtle" aria-hidden="true" />
    </div>
  );
  if (label === undefined && hint === undefined && error === undefined) return control;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={ids.id} className={containerClassName} inline={inline}>
      {control}
    </Field>
  );
}
