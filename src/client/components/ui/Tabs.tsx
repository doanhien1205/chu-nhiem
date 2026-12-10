import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { CountBadge } from './Badge';

export interface TabItem<V extends string = string> {
  value: V;
  label: ReactNode;
  icon?: ReactNode;
  /** Số đếm hiển thị cạnh nhãn */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps<V extends string = string> {
  items: ReadonlyArray<TabItem<V>>;
  /** Có kiểm soát */
  value?: V;
  onChange?: (value: V) => void;
  /** Không kiểm soát */
  defaultValue?: V;
  variant?: 'underline' | 'pills' | 'segmented';
  size?: 'sm' | 'md';
  /** Giãn đều các tab */
  fullWidth?: boolean;
  className?: string;
  'aria-label'?: string;
  /** Tiền tố id cho panel: dùng cùng <TabPanel> để nối aria-controls */
  idPrefix?: string;
}

const variantClass = {
  underline: {
    list: 'gap-1 border-b border-border',
    tab: 'rounded-t-md border-b-2 border-transparent px-3 text-fg-muted hover:text-fg hover:border-border-strong -mb-px',
    active: 'border-brand-600 text-brand-700 dark:text-brand-300 font-semibold',
  },
  pills: {
    list: 'gap-1',
    tab: 'rounded-md px-3 text-fg-muted hover:bg-surface-muted hover:text-fg',
    active: 'bg-brand-50 text-brand-700 font-semibold dark:bg-brand-950 dark:text-brand-200',
  },
  segmented: {
    list: 'gap-0.5 rounded-lg bg-surface-sunken p-0.5',
    tab: 'rounded-md px-3 text-fg-muted hover:text-fg',
    active: 'bg-surface text-fg font-semibold shadow-xs',
  },
} as const;

/**
 * Thanh tab accessible (role=tablist, phím mũi tên/Home/End).
 * Nội dung tab do nơi dùng render theo `value`; dùng <TabPanel> để gắn aria.
 */
export function Tabs<V extends string = string>({
  items,
  value,
  onChange,
  defaultValue,
  variant = 'underline',
  size = 'md',
  fullWidth,
  className,
  idPrefix,
  ...rest
}: TabsProps<V>) {
  const auto = useId();
  const prefix = idPrefix ?? `tabs-${auto}`;
  const [inner, setInner] = useState<V | undefined>(defaultValue ?? items[0]?.value);
  const current = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (v: V) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
    if (enabled.length === 0) return;
    const pos = enabled.indexOf(index);
    let next: number | undefined;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = enabled[(pos + 1) % enabled.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    const item = items[next];
    if (!item) return;
    refs.current[next]?.focus();
    select(item.value);
  };

  const v = variantClass[variant];

  return (
    <div
      role="tablist"
      aria-label={rest['aria-label']}
      className={cn('flex overflow-x-auto scrollbar-thin print:hidden', v.list, className)}
    >
      {items.map((item, i) => {
        const active = item.value === current;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${prefix}-tab-${item.value}`}
            aria-selected={active}
            aria-controls={`${prefix}-panel-${item.value}`}
            tabIndex={active ? 0 : -1}
            disabled={item.disabled}
            onClick={() => select(item.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap transition-colors select-none',
              'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600',
              'disabled:cursor-not-allowed disabled:opacity-50',
              size === 'sm' ? 'h-8 text-[13px]' : 'h-10 text-sm',
              fullWidth && 'flex-1',
              v.tab,
              active && v.active,
            )}
          >
            {item.icon && (
              <span className="inline-flex [&>svg]:size-4" aria-hidden="true">
                {item.icon}
              </span>
            )}
            {item.label}
            {item.count !== undefined && item.count > 0 && <CountBadge count={item.count} tone={active ? 'brand' : 'neutral'} />}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  /** Phải trùng idPrefix của Tabs */
  idPrefix: string;
  value: string;
  active: boolean;
  className?: string;
  children: ReactNode;
  /** Giữ DOM khi ẩn (mặc định unmount) */
  keepMounted?: boolean;
}

export function TabPanel({ idPrefix, value, active, className, children, keepMounted }: TabPanelProps) {
  if (!active && !keepMounted) return null;
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${value}`}
      aria-labelledby={`${idPrefix}-tab-${value}`}
      hidden={!active}
      tabIndex={0}
      className={cn('focus-visible:outline-none', className)}
    >
      {children}
    </div>
  );
}
