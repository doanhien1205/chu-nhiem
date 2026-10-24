import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '../../lib/cn';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  /** Mô tả phụ dưới tiêu đề */
  description?: ReactNode;
  /** ms; 0 = không tự ẩn. Mặc định 4000 (lỗi 6000) */
  duration?: number;
  /** Nút hành động (vd Hoàn tác) */
  action?: { label: string; onClick: () => void };
  /** id tuỳ chọn để cập nhật/ghi đè toast cùng id */
  id?: string;
}

export interface ToastItem extends ToastOptions {
  id: string;
  kind: ToastKind;
  title: ReactNode;
}

export interface ToastApi {
  toast: (kind: ToastKind, title: ReactNode, opts?: ToastOptions) => string;
  success: (title: ReactNode, opts?: ToastOptions) => string;
  error: (title: ReactNode, opts?: ToastOptions) => string;
  info: (title: ReactNode, opts?: ToastOptions) => string;
  warning: (title: ReactNode, opts?: ToastOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) window.clearTimeout(t);
    timers.current.delete(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.clear();
    setItems([]);
  }, []);

  const toast = useCallback<ToastApi['toast']>(
    (kind, title, opts = {}) => {
      const id = opts.id ?? `t${++seq}`;
      const duration = opts.duration ?? (kind === 'error' ? 6000 : 4000);
      setItems((prev) => {
        const next = prev.filter((i) => i.id !== id);
        next.push({ ...opts, id, kind, title });
        return next.slice(-5); // tối đa 5 toast
      });
      const existing = timers.current.get(id);
      if (existing) window.clearTimeout(existing);
      if (duration > 0) {
        timers.current.set(
          id,
          window.setTimeout(() => dismiss(id), duration),
        );
      }
      return id;
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      success: (t, o) => toast('success', t, o),
      error: (t, o) => toast('error', t, o),
      info: (t, o) => toast('info', t, o),
      warning: (t, o) => toast('warning', t, o),
      dismiss,
      dismissAll,
    }),
    [toast, dismiss, dismissAll],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport items={items} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

/** `const toast = useToast(); toast.success('Đã lưu')` */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast() phải được dùng bên trong <ToastProvider>');
  return ctx;
}

const kindStyle: Record<ToastKind, { icon: ReactNode; bar: string; iconColor: string }> = {
  success: { icon: <CircleCheck />, bar: 'bg-success-500', iconColor: 'text-success-600' },
  error: { icon: <CircleAlert />, bar: 'bg-danger-500', iconColor: 'text-danger-600' },
  warning: { icon: <TriangleAlert />, bar: 'bg-warning-500', iconColor: 'text-warning-600' },
  info: { icon: <Info />, bar: 'bg-info-500', iconColor: 'text-info-600' },
};

function ToastViewport({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: string) => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[200] flex flex-col items-center gap-2 p-4 sm:items-end"
      aria-live="polite"
      aria-relevant="additions"
      data-print-hide
    >
      {items.map((item) => {
        const s = kindStyle[item.kind];
        return (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto relative flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-lg border border-border bg-surface-elevated p-3.5 pl-4 shadow-lg',
              'animate-in',
            )}
          >
            <span className={cn('absolute inset-y-0 left-0 w-1', s.bar)} aria-hidden="true" />
            <span className={cn('mt-0.5 inline-flex shrink-0 [&>svg]:size-5', s.iconColor)} aria-hidden="true">
              {s.icon}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-fg">{item.title}</p>
              {item.description && <p className="mt-0.5 text-fg-muted">{item.description}</p>}
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    onDismiss(item.id);
                  }}
                  className="mt-1.5 text-sm font-medium text-brand-600 hover:underline"
                >
                  {item.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              className="-mr-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg"
              aria-label="Đóng thông báo"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
