import type { ReactNode } from 'react';
import { GraduationCap } from 'lucide-react';
import { cn } from '../../lib/cn';

export const APP_NAME = 'Sổ chủ nhiệm';

/** Logo + tên ứng dụng. */
export function BrandMark({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-xs" aria-hidden="true">
        <GraduationCap className="size-5" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold leading-tight text-fg">{APP_NAME}</span>
          <span className="block truncate text-[11px] leading-tight text-fg-muted">GVCN THCS · TT22/2021</span>
        </span>
      )}
    </div>
  );
}

/** Màn hình toàn trang căn giữa (đăng nhập, tạo lớp đầu tiên, lỗi khởi động). */
export function CenteredScreen({ children, width = 'md', className }: { children: ReactNode; width?: 'sm' | 'md' | 'lg'; className?: string }) {
  const w = width === 'sm' ? 'max-w-sm' : width === 'lg' ? 'max-w-2xl' : 'max-w-md';
  return (
    <div className={cn('flex min-h-dvh flex-col items-center justify-center bg-surface-sunken px-4 py-10', className)}>
      <div className={cn('w-full', w)}>{children}</div>
    </div>
  );
}
