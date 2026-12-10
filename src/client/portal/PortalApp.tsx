import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { usePortalSession } from './api';
import { PORTAL_BASE, PORTAL_PATHS, loginPathWithNext, safeNext } from './components/paths';
import { PortalShell } from './components/PortalShell';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { AttendancePage } from './pages/AttendancePage';
import { FeedbackPage } from './pages/FeedbackPage';
import { FundPage } from './pages/FundPage';
import { LeavePage } from './pages/LeavePage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ScoresPage } from './pages/ScoresPage';
import { SeatingPage } from './pages/SeatingPage';

/** Tiền tố đường dẫn của cổng (App.tsx dựa vào đây để không đi qua AuthGate/ClassProvider). */
export { PORTAL_BASE };

/**
 * Cổng phụ huynh (`/phu-huynh/*`, docs/DESIGN.md mục 9.5): layout mobile-first, KHÔNG dùng AppShell,
 * phiên riêng (cookie `cn_portal`). Routes:
 * - `/phu-huynh` – đăng nhập nếu chưa có phiên (hỗ trợ `?next=`), ngược lại Tổng quan
 * - `/phu-huynh/{cho-ngoi,hoc-tap,chuyen-can,quy,thong-bao,xin-phep,gop-y}` – cần phiên, chưa có → về đăng nhập kèm `?next=`
 */
export function PortalApp() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path={PORTAL_BASE} element={<PortalShell />}>
          <Route index element={<HomeRoute />} />
          <Route path={rel(PORTAL_PATHS.seating)} element={<RequireSession><SeatingPage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.scores)} element={<RequireSession><ScoresPage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.attendance)} element={<RequireSession><AttendancePage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.fund)} element={<RequireSession><FundPage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.announcements)} element={<RequireSession><AnnouncementsPage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.leave)} element={<RequireSession><LeavePage /></RequireSession>} />
          <Route path={rel(PORTAL_PATHS.feedback)} element={<RequireSession><FeedbackPage /></RequireSession>} />
          <Route path="*" element={<Navigate to={PORTAL_BASE} replace />} />
        </Route>
        <Route path="*" element={<Navigate to={PORTAL_BASE} replace />} />
      </Routes>
    </>
  );
}

function rel(path: string): string {
  return path.slice(PORTAL_BASE.length + 1);
}

/** `/phu-huynh`: chưa đăng nhập → form; đã đăng nhập → `?next=` (nếu có) hoặc Tổng quan. */
function HomeRoute() {
  const session = usePortalSession();
  const [params] = useSearchParams();
  if (!session.data) return <LoginPage />;
  const next = params.get('next');
  if (next && safeNext(next) !== PORTAL_BASE) return <Navigate to={safeNext(next)} replace />;
  return <OverviewPage />;
}

/** Trang con cần phiên phụ huynh; phiên mất (kể cả hết hạn giữa chừng) → về đăng nhập, giữ `?next=`. */
function RequireSession({ children }: { children: ReactNode }) {
  const session = usePortalSession();
  const location = useLocation();
  if (!session.data) return <Navigate to={loginPathWithNext(location.pathname, location.search)} replace />;
  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}
