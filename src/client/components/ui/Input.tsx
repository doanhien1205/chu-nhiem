import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { controlClass, controlSize, Field, useFieldIds, type ControlSize } from './Field';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: ControlSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Phần tử phụ bên phải (nút xoá, đơn vị…) */
  rightAddon?: ReactNode;
  /** Class cho khung ngoài (Field) */
  containerClassName?: string;
  inline?: boolean;
}

export function Input({
  label,
  hint,
  error,
  size = 'md',
  leftIcon,
  rightIcon,
  rightAddon,
  containerClassName,
  inline,
  className,
  id,
  required,
  ...rest
}: InputProps) {
  const ids = useFieldIds(id, !!hint, !!error);
  const control = (
    <div className="relative flex items-center">
      {leftIcon && (
        <span className="pointer-events-none absolute left-2.5 inline-flex text-fg-subtle [&>svg]:size-4" aria-hidden="true">
          {leftIcon}
        </span>
      )}
      <input
        id={ids.id}
        aria-invalid={ids.invalid || undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        required={required}
        className={cn(controlClass, controlSize[size], leftIcon && 'pl-9', (rightIcon || rightAddon) && 'pr-9', className)}
        {...rest}
      />
      {rightAddon ? (
        <span className="absolute right-1.5 inline-flex items-center">{rightAddon}</span>
      ) : rightIcon ? (
        <span className="pointer-events-none absolute right-2.5 inline-flex text-fg-subtle [&>svg]:size-4" aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}
    </div>
  );
  if (label === undefined && hint === undefined && error === undefined) return control;
  return (
    <Field label={label} hint={hint} error={error} required={required} htmlFor={ids.id} className={containerClassName} inline={inline}>
      {control}
    </Field>
  );
}
