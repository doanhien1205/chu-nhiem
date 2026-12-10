import { useEffect, type ReactNode } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { GraduationCap, LogOut } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { LoadingBlock } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { isPortalDisabledError, usePortalLogout, usePortalOverview, usePortalSession } from '../api';
import { PORTAL_BASE, PORTAL_TITLE } from './paths';
import { PortalNav } from './PortalNav';
import { PortalDisabled } from './QueryBoundary';

/**
 * Khung cổng phụ huynh: header gọn (logo, tên cổng, lớp/trường, đăng xuất), nội dung tối đa 2xl căn giữa,
 * thanh điều hướng dưới (điện thoại) / dưới header (màn rộng) khi đã đăng nhập.
 */
export function PortalShell() {
  const session = usePortalSession();
  const loggedIn = !!session.data;
  // Tổng quan cũng cung cấp `settings` để ẩn/hiện mục điều hướng và tên trường cho header
  const overview = usePortalOverview(loggedIn);
  const logout = usePortalLogout();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    const prev = document.title;
    document.title = PORTAL_TITLE;
    return () => {
      document.title = prev;
    };
  }, []);

  const doLogout = async () => {
    try {
      await logout.mutateAsync();
    } catch {
      /* onSettled đã xoá phiên phía client; cookie hết hạn thì máy chủ cũng không còn phiên */
    }
    toast.info('Đã đăng xuất');
    void navigate(PORTAL_BASE, { replace: true });
  };

  const subtitle = session.data
    ? [`Lớp ${session.data.className}`, overview.data?.classInfo.schoolName || session.data.schoolYear].filter(Boolean).join(' · ')
    : 'Sổ chủ nhiệm · THCS';

  let content: ReactNode;
  if (session.isPending) content = <LoadingBlock label="Đang kiểm tra phiên đăng nhập…" />;
  else if (session.isError) {
    content = isPortalDisabledError(session.error) ? (
      <PortalDisabled />
    ) : (
      <ErrorState error={session.error} title="Không kết nối được cổng" onRetry={() => void session.refetch()} retrying={session.isFetching} />
    );
  } else content = <Outlet />;

  return (
    <div className="flex min-h-dvh flex-col bg-surface-sunken">
      <header className="sticky top-0 z-40 border-b border-border bg-surface" data-print-hide>
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-2.5 px-4">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-xs" aria-hidden="true">
            <GraduationCap className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-tight text-fg">Cổng phụ huynh</span>
            <span className="block truncate text-[11.5px] leading-tight text-fg-muted">{subtitle}</span>
          </span>
          {loggedIn && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void doLogout()}
              loading={logout.isPending}
              leftIcon={<LogOut />}
              className="-mr-2 shrink-0 text-fg-muted"
              aria-label="Đăng xuất"
            >
              <span className="hidden sm:inline">Đăng xuất</span>
            </Button>
          )}
        </div>
      </header>

      {loggedIn && <PortalNav settings={overview.data?.settings} />}

      <main id="main" className={cn('mx-auto w-full max-w-2xl flex-1 px-4 pt-4', loggedIn ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-8' : 'pb-8')}>
        {content}
      </main>
    </div>
  );
}
