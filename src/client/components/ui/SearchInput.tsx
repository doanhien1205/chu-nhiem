import type { InputHTMLAttributes } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { controlClass, controlSize, type ControlSize } from './Field';

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'value' | 'onChange' | 'type'> {
  value: string;
  onValueChange: (value: string) => void;
  size?: ControlSize;
  /** Nhãn cho trình đọc màn hình (mặc định "Tìm kiếm") */
  'aria-label'?: string;
}

/** Ô tìm kiếm với icon kính lúp và nút xoá; Esc để xoá nhanh. */
export function SearchInput({
  value,
  onValueChange,
  size = 'md',
  placeholder = 'Tìm kiếm…',
  className,
  onKeyDown,
  ...rest
}: SearchInputProps) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="pointer-events-none absolute left-2.5 size-4 text-fg-subtle" aria-hidden="true" />
      <input
        type="search"
        role="searchbox"
        aria-label={rest['aria-label'] ?? 'Tìm kiếm'}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!e.defaultPrevented && e.key === 'Escape' && value) {
            e.preventDefault();
            onValueChange('');
          }
        }}
        className={cn(controlClass, controlSize[size], 'pl-9 pr-8 [&::-webkit-search-cancel-button]:hidden')}
        {...rest}
      />
      {value && (
        <button
          type="button"
          onClick={() => onValueChange('')}
          className="absolute right-1.5 inline-flex size-6 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg"
          aria-label="Xoá tìm kiếm"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
