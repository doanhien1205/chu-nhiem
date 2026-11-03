import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { queryClient } from './api/queryClient';
import { LoadingBlock } from './components/ui/Spinner';
import { ToastProvider } from './components/ui/Toast';
import { AuthGate } from './providers/AuthGate';
import { ClassProvider } from './providers/ClassProvider';
import { AppRoutes, PATHS } from './routes';

// Cổng phụ huynh nạp trễ: GVCN không tải mã của cổng và ngược lại.
const PortalApp = lazy(() => import('./portal/PortalApp').then((m) => ({ default: m.PortalApp })));

/** `true` khi đang mở cổng phụ huynh (`/phu-huynh` hoặc `/phu-huynh/...`). */
function isPortalPath(pathname: string): boolean {
  return pathname === PATHS.portal || pathname.startsWith(`${PATHS.portal}/`);
}

/**
 * Cây provider:
 * - GVCN: QueryClient → Toast → Router → AuthGate (đăng nhập) → ClassProvider (lớp hiện tại) → Routes.
 * - Cổng phụ huynh (`/phu-huynh/*`): QueryClient → Toast → Router → PortalApp – KHÔNG qua AuthGate/ClassProvider
 *   vì cổng có phiên đăng nhập riêng (cookie `cn_portal`).
 */
export function App() {
  if (isPortalPath(window.location.pathname)) {
    return (
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <BrowserRouter>
            <Suspense fallback={<LoadingBlock label="Đang tải cổng phụ huynh…" className="min-h-dvh" />}>
              <PortalApp />
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AuthGate>
            <ClassProvider>
              <AppRoutes />
            </ClassProvider>
          </AuthGate>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
