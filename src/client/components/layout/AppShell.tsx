import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import {
  Award,
  Bell,
  CalendarCheck,
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAlerts, useClasses, useLeaveRequests, useSetCurrentClass } from '../../api/hooks';
import { cn } from '../../lib/cn';
import { formatWeekdayDate } from '../../lib/format';
import { semesterLabel } from '../../lib/semester';
import { useLocalStorage } from '../../lib/useLocalStorage';
import { useAuth } from '../../providers/AuthGate';
import { useCurrentClass } from '../../providers/ClassContext';
import { CountBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Tooltip } from '../ui/Tooltip';
import { APP_NAME, BrandMark } from './CenteredScreen';

/** Loại badge trên mục điều hướng: cảnh báo chưa xử lý / đơn xin phép chờ duyệt */
type NavBadge = 'alerts' | 'leave';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  /** Khoá để gắn badge */
  badge?: NavBadge;
}

/** Nhãn đọc màn hình cho badge (số đếm chèn ở đầu) */
const BADGE_LABEL: Record<NavBadge, string> = { alerts: 'cảnh báo chưa xử lý', leave: 'đơn xin phép chờ duyệt' };

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Tổng quan', icon: <LayoutDashboard />, end: true },
  { to: '/hoc-sinh', label: 'Học sinh', icon: <Users /> },
  { to: '/so-do-lop', label: 'Sơ đồ lớp', icon: <LayoutGrid /> },
  { to: '/diem', label: 'Bảng điểm', icon: <ClipboardList /> },
  { to: '/vi-pham', label: 'Vi phạm & kỷ luật', icon: <ShieldAlert /> },
  { to: '/chuyen-can', label: 'Chuyên cần', icon: <CalendarCheck /> },
  { to: '/ren-luyen', label: 'Rèn luyện', icon: <Award /> },
  { to: '/tong-hop', label: 'Tổng hợp', icon: <ChartColumn /> },
  { to: '/canh-bao', label: 'Cảnh báo', icon: <Bell />, badge: 'alerts' },
  { to: '/quy-lop', label: 'Quỹ lớp', icon: <Wallet /> },
  { to: '/so-chu-nhiem', label: 'Sổ chủ nhiệm', icon: <NotebookPen />, badge: 'leave' },
  { to: '/tin-nhan', label: 'Tin nhắn Zalo', icon: <MessageCircle /> },
  { to: '/cai-dat', label: 'Cài đặt', icon: <Settings /> },
];

/**
 * Khung ứng dụng: sidebar trái (thu gọn được; drawer trên mobile) + header + vùng nội dung (<Outlet/>).
 */
export function AppShell() {
  const [collapsed, setCollapsed] = useLocalStorage<boolean>('ui.sidebar.collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { classId } = useCurrentClass();
  const alerts = useAlerts(classId);
  const pendingAlerts = alerts.data?.filter((a) => !a.dismissed).length ?? 0;
  const pendingLeave = useLeaveRequests(classId, { status: 'cho_duyet' });
  const pendingLeaveCount = pendingLeave.data?.length ?? 0;

  // đóng drawer khi đổi trang
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Esc đóng drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const badgeCount = (item: NavItem) => {
    if (item.badge === 'alerts') return pendingAlerts;
    if (item.badge === 'leave') return pendingLeaveCount;
    return 0;
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-surface-sunken">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] focus:rounded-md focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-white"
      >
        Bỏ qua điều hướng
      </a>

      {/* Sidebar desktop */}
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
        aria-label="Điều hướng chính"
      >
        <div className={cn('flex h-16 items-center border-b border-border px-3', collapsed && 'justify-center')}>
          <BrandMark compact={collapsed} />
        </div>
        <nav className="flex-1 overflow-y-auto scrollbar-thin p-2">
          <ul className="flex flex-col gap-0.5">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <SidebarLink item={item} collapsed={collapsed} count={badgeCount(item)} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-border p-2">
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            fullWidth={!collapsed}
            className={cn(!collapsed && 'justify-start text-fg-muted')}
            onClick={() => setCollapsed((c) => !c)}
            aria-pressed={collapsed}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            leftIcon={collapsed ? undefined : <PanelLeftClose />}
          >
            {collapsed ? <PanelLeftOpen /> : 'Thu gọn'}
          </Button>
        </div>
      </aside>

      {/* Drawer mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[90] md:hidden" role="dialog" aria-modal="true" aria-label="Điều hướng chính">
          <div className="absolute inset-0 bg-black/45" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-3">
              <BrandMark />
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
                <X />
              </Button>
            </div>
            <nav className="flex-1 overflow-y-auto p-2">
              <ul className="flex flex-col gap-0.5">
                {NAV_ITEMS.map((item) => (
                  <li key={item.to}>
                    <SidebarLink item={item} collapsed={false} count={badgeCount(item)} />
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
      )}

      {/* Cột phải: header + nội dung */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader onOpenMenu={() => setMobileOpen(true)} />
        <main id="main" className="app-main min-h-0 flex-1 overflow-y-auto scrollbar-thin" tabIndex={-1}>
          <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

function SidebarLink({ item, collapsed, count }: { item: NavItem; collapsed: boolean; count: number }) {
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'group relative flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium no-underline transition-colors hover:no-underline',
          'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600',
          isActive
            ? 'bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200'
            : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
          collapsed && 'justify-center px-0',
        )
      }
      aria-label={collapsed ? item.label : undefined}
    >
      {({ isActive }) => (
        <>
          <span
            className={cn('inline-flex shrink-0 [&>svg]:size-5', isActive ? 'text-brand-600 dark:text-brand-300' : 'text-fg-subtle group-hover:text-fg-muted')}
            aria-hidden="true"
          >
            {item.icon}
          </span>
          {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
          {count > 0 && (
            <CountBadge
              count={count}
              className={cn(collapsed && 'absolute -top-0.5 -right-0.5')}
              aria-label={`${count} ${BADGE_LABEL[item.badge ?? 'alerts']}`}
            />
          )}
        </>
      )}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip content={count > 0 ? `${item.label} (${count})` : item.label} side="right" className="w-full">
      {link}
    </Tooltip>
  );
}

function AppHeader({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { classInfo, semester, today } = useCurrentClass();
  const auth = useAuth();
  const toast = useToast();
  const classes = useClasses();
  const setCurrent = useSetCurrentClass();
  const multi = (classes.data?.length ?? 0) > 1;

  const onSwitch = async (id: number) => {
    if (id === classInfo.id) return;
    try {
      await setCurrent.mutateAsync(id);
      toast.success('Đã chuyển lớp');
    } catch (e) {
      toast.error('Không chuyển được lớp', { description: e instanceof Error ? e.message : undefined });
    }
  };

  const onLogout = async () => {
    try {
      await auth.logout();
    } catch (e) {
      toast.error('Không đăng xuất được', { description: e instanceof Error ? e.message : undefined });
    }
  };

  return (
    <header className="app-header flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface px-3 md:px-6">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onOpenMenu} aria-label="Mở menu">
        <Menu />
      </Button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
          {multi ? (
            <label className="inline-flex items-center gap-1">
              <span className="sr-only">Chọn lớp</span>
              <select
                value={classInfo.id}
                onChange={(e) => void onSwitch(Number(e.target.value))}
                disabled={setCurrent.isPending}
                className="h-8 rounded-md border border-border bg-surface px-2 text-base font-semibold"
                aria-label="Chọn lớp đang chủ nhiệm"
              >
                {classes.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    Lớp {c.name} · {c.schoolYear}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <h1 className="truncate text-base font-semibold leading-tight md:text-lg">Lớp {classInfo.name}</h1>
          )}
          <span className="text-sm text-fg-muted">
            Năm học {classInfo.schoolYear} · <span className="font-medium text-brand-700 dark:text-brand-300">{semesterLabel(semester)}</span>
          </span>
        </div>
        <p className="hidden truncate text-xs text-fg-subtle sm:block">
          {classInfo.schoolName || APP_NAME}
          {classInfo.teacherName ? ` · GVCN: ${classInfo.teacherName}` : ''}
        </p>
      </div>

      <time dateTime={today} className="hidden text-sm text-fg-muted lg:block">
        {formatWeekdayDate(today)}
      </time>

      {auth.requiresPassword && (
        <Tooltip content="Đăng xuất" side="bottom">
          <Button variant="ghost" size="icon" onClick={() => void onLogout()} loading={auth.loggingOut} aria-label="Đăng xuất">
            <LogOut />
          </Button>
        </Tooltip>
      )}
    </header>
  );
}
