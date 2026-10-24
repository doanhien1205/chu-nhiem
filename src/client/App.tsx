import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { queryClient } from './api/queryClient';
import { ToastProvider } from './components/ui/Toast';
import { AuthGate } from './providers/AuthGate';
import { ClassProvider } from './providers/ClassProvider';
import { AppRoutes } from './routes';

/**
 * Cây provider: QueryClient → Toast → Router → AuthGate (đăng nhập) → ClassProvider (lớp hiện tại) → Routes.
 */
export function App() {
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
