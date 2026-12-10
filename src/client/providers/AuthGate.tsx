import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthStatus } from '../../shared/types';
import { useAuthStatus, useLogout } from '../api/hooks';
import { AUTH_REQUIRED_EVENT } from '../api/http';
import { keys } from '../api/keys';
import { BrandMark, CenteredScreen } from '../components/layout/CenteredScreen';
import { ErrorState } from '../components/ui/Callout';
import { LoadingBlock } from '../components/ui/Spinner';
import { LoginPage } from '../pages/LoginPage';

export interface AuthContextValue {
  status: AuthStatus;
  requiresPassword: boolean;
  authenticated: boolean;
  /** Gọi sau khi POST /auth/login thành công */
  markLoggedIn: () => void;
  logout: () => Promise<void>;
  loggingOut: boolean;
  refresh: () => Promise<unknown>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth() phải được dùng bên trong <AuthGate>');
  return v;
}

/**
 * Cổng xác thực: gọi GET /auth/status; nếu cần mật khẩu mà chưa đăng nhập → hiển thị trang đăng nhập.
 * Lắng nghe sự kiện `auth:required` (phát từ api/http khi gặp 401) để buộc đăng nhập lại.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const query = useAuthStatus();
  const logoutMut = useLogout();
  const [forced, setForced] = useState(false);

  useEffect(() => {
    const onRequired = () => {
      setForced(true);
      qc.setQueryData<AuthStatus>(keys.auth(), (old) => (old ? { ...old, authenticated: false } : old));
    };
    window.addEventListener(AUTH_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, onRequired);
  }, [qc]);

  const markLoggedIn = useCallback(() => {
    setForced(false);
    qc.setQueryData<AuthStatus>(keys.auth(), { requiresPassword: true, authenticated: true });
    // dữ liệu tải trước khi đăng nhập (nếu có) có thể là lỗi 401 → tải lại tất cả
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
  }, [qc]);

  const logout = useCallback(async () => {
    await logoutMut.mutateAsync();
    setForced(true);
    qc.setQueryData<AuthStatus>(keys.auth(), { requiresPassword: true, authenticated: false });
  }, [logoutMut, qc]);

  const status = query.data;
  const value = useMemo<AuthContextValue | null>(() => {
    if (!status) return null;
    return {
      status,
      requiresPassword: status.requiresPassword,
      authenticated: status.authenticated && !forced,
      markLoggedIn,
      logout,
      loggingOut: logoutMut.isPending,
      refresh: () => query.refetch(),
    };
  }, [status, forced, markLoggedIn, logout, logoutMut.isPending, query]);

  if (query.isPending) {
    return (
      <CenteredScreen width="sm">
        <BrandMark className="mb-6 justify-center" />
        <LoadingBlock label="Đang kết nối máy chủ…" className="py-6" />
      </CenteredScreen>
    );
  }

  if (query.isError || !value) {
    return (
      <CenteredScreen width="sm">
        <BrandMark className="mb-6 justify-center" />
        <ErrorState
          title="Không kết nối được máy chủ"
          error={query.error ?? new Error('Không nhận được trạng thái đăng nhập')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
        <p className="mt-4 text-center text-xs text-fg-muted">
          Hãy chắc chắn máy chủ đang chạy (<code className="font-mono">npm run dev</code> hoặc <code className="font-mono">npm start</code>).
        </p>
      </CenteredScreen>
    );
  }

  const needsLogin = value.requiresPassword && !value.authenticated;

  return <AuthContext value={value}>{needsLogin ? <LoginPage /> : children}</AuthContext>;
}
