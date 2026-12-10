import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { cn } from '../../lib/cn';
import { PORTAL_PATHS } from './paths';

export interface PortalPageProps {
  title: ReactNode;
  description?: ReactNode;
  /** Biểu tượng lucide cạnh tiêu đề */
  icon?: ReactNode;
  /** Ẩn nút "Tổng quan" (trang tổng quan) */
  hideBack?: boolean;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Khung trang con của cổng: nút quay lại tổng quan, tiêu đề to dễ đọc, nội dung xếp dọc. */
export function PortalPage({ title, description, icon, hideBack, actions, className, children }: PortalPageProps) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-col gap-1.5">
        {!hideBack && (
          <Link
            to={PORTAL_PATHS.home}
            className="-ml-1 inline-flex w-fit items-center gap-0.5 rounded-md px-1 py-0.5 text-sm font-medium text-brand-600 no-underline hover:bg-brand-50 hover:no-underline dark:hover:bg-brand-950"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Tổng quan
          </Link>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && (
              <span
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 [&>svg]:size-5"
                aria-hidden="true"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-semibold leading-7">{title}</h1>
              {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

/** Tiêu đề nhỏ cho một khối trong trang (vd "10 lần nghỉ gần nhất"). */
export function SectionTitle({ children, className, count }: { children: ReactNode; className?: string; count?: number }) {
  return (
    <h2 className={cn('flex items-center gap-2 text-[15px] font-semibold text-fg', className)}>
      {children}
      {count !== undefined && (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-muted px-1.5 text-xs font-medium text-fg-muted tabular-nums">
          {count}
        </span>
      )}
    </h2>
  );
}

/** Dòng "nhãn – giá trị" dùng trong các thẻ. */
export function InfoRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 py-1.5 text-sm', className)}>
      <span className="shrink-0 text-fg-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-fg">{children}</span>
    </div>
  );
}
