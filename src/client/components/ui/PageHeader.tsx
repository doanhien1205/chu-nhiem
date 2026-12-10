import { useEffect, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../../lib/cn';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Nút hành động bên phải */
  actions?: ReactNode;
  /** Dòng nhỏ phía trên tiêu đề (vd "Học sinh / Hồ sơ") */
  eyebrow?: ReactNode;
  /** Liên kết quay lại */
  backTo?: string;
  backLabel?: string;
  /** Nội dung dưới tiêu đề (Tabs, bộ lọc) */
  children?: ReactNode;
  /** Đặt document.title (mặc định dùng title nếu là chuỗi) */
  documentTitle?: string | false;
  className?: string;
}

const APP_NAME = 'Sổ chủ nhiệm';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  backTo,
  backLabel = 'Quay lại',
  children,
  documentTitle,
  className,
}: PageHeaderProps) {
  const docTitle = documentTitle === false ? null : (documentTitle ?? (typeof title === 'string' ? title : null));
  useEffect(() => {
    if (!docTitle) return;
    const prev = document.title;
    document.title = `${docTitle} – ${APP_NAME}`;
    return () => {
      document.title = prev;
    };
  }, [docTitle]);

  return (
    <header className={cn('mb-5 flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          {backTo && (
            <Link to={backTo} className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-fg-muted no-underline hover:text-brand-600">
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {backLabel}
            </Link>
          )}
          {eyebrow && <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">{eyebrow}</p>}
          <h1 className="text-xl font-semibold leading-tight md:text-2xl">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-sm text-fg-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">{actions}</div>}
      </div>
      {children}
    </header>
  );
}
