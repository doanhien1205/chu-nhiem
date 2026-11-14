/** Menu thả xuống đơn giản (bấm ra ngoài / Esc để đóng). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button, type ButtonSize, type ButtonVariant } from '../../components/ui/Button';
import { cn } from '../../lib/cn';

export interface MenuItem {
  key: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function DropdownMenu({
  label,
  icon,
  items,
  align = 'left',
  variant = 'secondary',
  size = 'sm',
  disabled,
  loading,
  width = 'w-64',
  children,
}: {
  label: ReactNode;
  icon?: ReactNode;
  items?: ReadonlyArray<MenuItem>;
  align?: 'left' | 'right';
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  width?: string;
  /** Nội dung tự do thay cho danh sách mục */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <Button
        variant={variant}
        size={size}
        leftIcon={icon}
        rightIcon={<ChevronDown />}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        loading={loading}
      >
        {label}
      </Button>
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute top-full z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-surface-elevated p-1 shadow-xl scrollbar-thin',
            align === 'right' ? 'right-0' : 'left-0',
            width,
          )}
        >
          {children}
          {items?.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
              className={cn(
                'flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50',
                it.danger ? 'text-danger-600' : 'text-fg',
                '[&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0',
              )}
            >
              {it.icon}
              <span className="min-w-0">
                <span className="block font-medium">{it.label}</span>
                {it.description && <span className="block text-xs text-fg-muted">{it.description}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
