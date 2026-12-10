import { useEffect, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { parseScoreInput } from '../../lib/format';
import { controlClass, controlSize, Field, useFieldIds, type ControlSize } from './Field';

export interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value' | 'onChange' | 'type' | 'min' | 'max' | 'step'> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: ControlSize;
  /** Giá trị số; null = rỗng */
  value: number | null | undefined;
  /** Gọi khi giá trị hợp lệ thay đổi (khi gõ, có kiểm tra min/max/decimals) */
  onValueChange: (value: number | null) => void;
  /** Gọi khi blur/Enter với giá trị đã chuẩn hoá */
  onCommit?: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Bước tăng/giảm bằng phím mũi tên (mặc định 1; điểm nên dùng 0.5 hoặc 0.1) */
  step?: number;
  /** Số chữ số thập phân tối đa (mặc định 1 – điểm TT22) */
  decimals?: number;
  /** Hiển thị dấu phẩy thập phân kiểu Việt Nam */
  viDecimal?: boolean;
  /** Căn giữa (dùng trong ô bảng điểm) */
  center?: boolean;
  containerClassName?: string;
  inline?: boolean;
  /** Đơn vị hiển thị bên phải (vd "buổi", "điểm") */
  unit?: ReactNode;
}

function clampRound(n: number, min: number | undefined, max: number | undefined, decimals: number): number {
  const f = 10 ** decimals;
  let v = Math.round(n * f) / f;
  if (min !== undefined && v < min) v = min;
  if (max !== undefined && v > max) v = max;
  return v;
}

function toText(v: number | null | undefined, viDecimal: boolean): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  const s = String(v);
  return viDecimal ? s.replace('.', ',') : s;
}

/**
 * Ô nhập số: chấp nhận "7,5" lẫn "7.5"; giữ chuỗi đang gõ cho đến khi blur/Enter mới chuẩn hoá.
 * Mũi tên lên/xuống tăng giảm theo `step`.
 */
export function NumberInput({
  label,
  hint,
  error,
  size = 'md',
  value,
  onValueChange,
  onCommit,
  min,
  max,
  step = 1,
  decimals = 1,
  viDecimal = true,
  center,
  containerClassName,
  inline,
  unit,
  className,
  id,
  required,
  onBlur,
  onKeyDown,
  ...rest
}: NumberInputProps) {
  const ids = useFieldIds(id, !!hint, !!error);
  const [text, setText] = useState(() => toText(value, viDecimal));
  const [focused, setFocused] = useState(false);

  // đồng bộ khi giá trị ngoài đổi (và không đang gõ)
  useEffect(() => {
    if (!focused) setText(toText(value, viDecimal));
  }, [value, focused, viDecimal]);

  const commit = (raw: string) => {
    const parsed = parseScoreInput(raw);
    const next = parsed === null ? null : clampRound(parsed, min, max, decimals);
    setText(toText(next, viDecimal));
    if (next !== value) onValueChange(next);
    onCommit?.(next);
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === 'Enter') {
      commit(e.currentTarget.value);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = parseScoreInput(e.currentTarget.value) ?? value ?? (min ?? 0);
      const next = clampRound(base + (e.key === 'ArrowUp' ? step : -step), min, max, decimals);
      setText(toText(next, viDecimal));
      onValueChange(next);
    }
  };

  const control = (
    <div className="relative flex items-center">
      <input
        id={ids.id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={ids.invalid || undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        required={required}
        onChange={(e) => {
          const raw = e.target.value;
          // chỉ cho số, dấu phẩy/chấm, dấu trừ
          if (!/^-?\d*([.,]\d*)?$/.test(raw)) return;
          setText(raw);
          const parsed = parseScoreInput(raw);
          if (parsed === null) {
            if (value !== null && value !== undefined) onValueChange(null);
            return;
          }
          const withinRange = (min === undefined || parsed >= min) && (max === undefined || parsed <= max);
          if (withinRange && parsed !== value) onValueChange(clampRound(parsed, min, max, decimals));
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          commit(e.target.value);
          onBlur?.(e);
        }}
        onKeyDown={handleKey}
        className={cn(controlClass, controlSize[size], 'tabular-nums', center && 'text-center', unit && 'pr-12', className)}
        {...rest}
      />
      {unit && (
        <span className="pointer-events-none absolute right-3 text-xs text-fg-subtle" aria-hidden="true">
          {unit}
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
