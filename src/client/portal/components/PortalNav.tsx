import type { ComponentType, SVGProps } from 'react';
import { NavLink } from 'react-router';
import { Armchair, Bell, CalendarCheck, FileText, GraduationCap, LayoutDashboard, Wallet } from 'lucide-react';
import type { PortalSettings } from '../../../shared/types';
import { cn } from '../../lib/cn';
import { Skeleton } from '../../components/ui/Skeleton';
import { PORTAL_PATHS } from './paths';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Ẩn khi GVCN tắt mục này */
  visible: (s: PortalSettings) => boolean;
}

const ITEMS: NavItem[] = [
  { to: PORTAL_PATHS.home, label: 'Tổng quan', icon: LayoutDashboard, visible: () => true },
  { to: PORTAL_PATHS.seating, label: 'Chỗ ngồi', icon: Armchair, visible: (s) => s.showSeating },
  { to: PORTAL_PATHS.scores, label: 'Học tập', icon: GraduationCap, visible: (s) => s.showScores },
  { to: PORTAL_PATHS.attendance, label: 'Chuyên cần', icon: CalendarCheck, visible: (s) => s.showAttendance },
  { to: PORTAL_PATHS.fund, label: 'Quỹ', icon: Wallet, visible: (s) => s.showFund },
  { to: PORTAL_PATHS.announcements, label: 'Thông báo', icon: Bell, visible: (s) => s.showAnnouncements },
  { to: PORTAL_PATHS.leave, label: 'Xin phép', icon: FileText, visible: (s) => s.allowLeaveRequests },
];

/** Số mục đang hiện (để trang khác biết có bao nhiêu phím tắt). */
export function visibleNavItems(settings: PortalSettings | undefined): Array<Pick<NavItem, 'to' | 'label'>> {
  if (!settings) return [];
  return ITEMS.filter((i) => i.visible(settings)).map(({ to, label }) => ({ to, label }));
}

/**
 * Thanh điều hướng: cố định dưới màn hình trên điện thoại (ngón cái với tới), chuyển thành thanh tab
 * dưới header trên màn hình rộng. Nút to (≥ 56px), nhãn ngắn; mục GVCN tắt thì ẩn.
 */
export function PortalNav({ settings, className }: { settings: PortalSettings | undefined; className?: string }) {
  const items = settings ? ITEMS.filter((i) => i.visible(settings)) : null;
  return (
    <nav
      aria-label="Điều hướng cổng phụ huynh"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85',
        'pb-[env(safe-area-inset-bottom)]',
        'md:sticky md:top-14 md:bottom-auto md:border-t-0 md:border-b md:pb-0',
        className,
      )}
      data-print-hide
    >
      <ul className="mx-auto flex w-full max-w-2xl items-stretch justify-between px-0.5 md:justify-start md:gap-0.5 md:px-2">
        {items
          ? items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to} className="min-w-0 flex-1 md:flex-none">
                  <NavLink
                    to={item.to}
                    end={item.to === PORTAL_PATHS.home}
                    className={({ isActive }) =>
                      cn(
                        'flex h-14 flex-col items-center justify-center gap-0.5 rounded-md px-0 text-[10px] font-medium leading-tight tracking-tight no-underline transition-colors',
                        'hover:no-underline md:h-12 md:flex-row md:gap-1.5 md:px-2 md:text-[13px]',
                        isActive ? 'text-brand-600 dark:text-brand-300' : 'text-fg-muted hover:text-fg',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={cn(
                            'inline-flex h-7 items-center justify-center rounded-full px-3 transition-colors md:h-auto md:px-0',
                            isActive && 'bg-brand-50 dark:bg-brand-950 md:bg-transparent',
                          )}
                          aria-hidden="true"
                        >
                          <Icon className="size-[22px] md:size-[18px]" strokeWidth={isActive ? 2.25 : 2} />
                        </span>
                        <span className="max-w-full whitespace-nowrap">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })
          : Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex h-14 flex-1 flex-col items-center justify-center gap-1.5 md:h-12" aria-hidden="true">
                <Skeleton className="size-6 md:size-4" />
                <Skeleton className="h-2.5 w-10" />
              </li>
            ))}
      </ul>
    </nav>
  );
}
