import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useLogin } from '../api/hooks';
import { ApiClientError, errorMessage } from '../api/http';
import { BrandMark, CenteredScreen } from '../components/layout/CenteredScreen';
import { Button } from '../components/ui/Button';
import { Callout } from '../components/ui/Callout';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../providers/AuthGate';

/**
 * Trang đăng nhập (chỉ khi ứng dụng được đặt mật khẩu).
 * Được AuthGate hiển thị trực tiếp khi chưa đăng nhập, hoặc qua route /dang-nhap.
 */
export function LoginPage() {
  const auth = useAuth();
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Đăng nhập – Sổ chủ nhiệm';
    return () => {
      document.title = prev;
    };
  }, []);

  // Vào /dang-nhap khi đã đăng nhập (hoặc không cần mật khẩu) → về trang chính
  if (!auth.requiresPassword || auth.authenticated) {
    return <Navigate to="/" replace />;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Vui lòng nhập mật khẩu');
      return;
    }
    try {
      await login.mutateAsync(password);
      auth.markLoggedIn();
      setPassword('');
      if (location.pathname === '/dang-nhap') void navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 400)) {
        setError('Mật khẩu không đúng. Vui lòng thử lại.');
      } else {
        setError(errorMessage(err));
      }
    }
  };

  return (
    <CenteredScreen width="sm">
      <BrandMark className="mb-6 justify-center" />
      <Card padding="lg">
        <div className="mb-5 flex flex-col items-center text-center">
          <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950" aria-hidden="true">
            <Lock className="size-6" />
          </span>
          <h1 className="text-lg font-semibold">Đăng nhập</h1>
          <p className="mt-1 text-sm text-fg-muted">Ứng dụng được bảo vệ bằng mật khẩu. Nhập mật khẩu để tiếp tục.</p>
        </div>

        <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
          <Input
            label="Mật khẩu"
            type={show ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError(null);
            }}
            error={error}
            rightAddon={
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="inline-flex size-7 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg"
                aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={show}
                tabIndex={-1}
              >
                {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              </button>
            }
          />
          <Button type="submit" size="lg" fullWidth loading={login.isPending} loadingText="Đang đăng nhập…">
            Đăng nhập
          </Button>
        </form>
      </Card>
      <Callout tone="neutral" compact className="mt-4">
        Quên mật khẩu? Đặt lại biến môi trường <code className="font-mono">APP_PASSWORD</code> hoặc xoá khoá <code className="font-mono">app.security</code>{' '}
        trong cơ sở dữ liệu rồi khởi động lại.
      </Callout>
    </CenteredScreen>
  );
}
