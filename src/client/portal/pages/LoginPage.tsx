import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { KeyRound, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { portalLoginSchema } from '../../../shared/schemas';
import { errorMessage, isApiClientError } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { isPortalDisabledError, usePortalLogin } from '../api';
import { safeNext } from '../components/paths';
import { PortalDisabled } from '../components/QueryBoundary';

type FieldErrors = Partial<Record<'studentCode' | 'phone', string>>;

/** Đăng nhập cổng bằng mã học sinh + SĐT phụ huynh đã đăng ký với GVCN. */
export function LoginPage() {
  const login = usePortalLogin();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [studentCode, setStudentCode] = useState('');
  const [phone, setPhone] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [disabled, setDisabled] = useState(false);

  if (disabled) return <PortalDisabled />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = portalLoginSchema.safeParse({ studentCode, phone });
    const errs: FieldErrors = {};
    if (!studentCode.trim()) errs.studentCode = 'Vui lòng nhập mã học sinh';
    if (!phone.trim()) errs.phone = 'Vui lòng nhập số điện thoại';
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'studentCode' || key === 'phone') && !errs[key]) {
          errs[key] = key === 'phone' ? 'Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0)' : 'Mã học sinh không hợp lệ';
        }
      }
    }
    setFieldErrors(errs);
    if (!parsed.success || Object.keys(errs).length) return;
    try {
      await login.mutateAsync(parsed.data);
      void navigate(safeNext(params.get('next')), { replace: true });
    } catch (err) {
      if (isPortalDisabledError(err)) setDisabled(true);
      else if (isApiClientError(err) && err.status === 401) setError('Mã học sinh hoặc số điện thoại không đúng');
      else if (isApiClientError(err) && err.status === 429) setError('Bạn đã thử quá nhiều lần, vui lòng đợi 15 phút');
      else if (isApiClientError(err) && err.status === 400) setError('Thông tin chưa hợp lệ, vui lòng kiểm tra lại');
      else setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-2 sm:py-6">
      <div className="flex flex-col items-center text-center">
        <span className="mb-3 inline-flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950" aria-hidden="true">
          <KeyRound className="size-7" />
        </span>
        <h1 className="text-2xl font-semibold">Chào phụ huynh!</h1>
        <p className="mt-1 text-[15px] text-fg-muted">Đăng nhập để xem chỗ ngồi, kết quả học tập, chuyên cần và thông báo của lớp con.</p>
      </div>

      <Card padding="lg">
        <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
          <Input
            label="Mã học sinh"
            name="studentCode"
            placeholder="HS001"
            autoComplete="username"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            size="lg"
            leftIcon={<UserRound />}
            required
            value={studentCode}
            onChange={(e) => {
              setStudentCode(e.target.value);
              if (fieldErrors.studentCode) setFieldErrors((f) => ({ ...f, studentCode: undefined }));
            }}
            error={fieldErrors.studentCode}
            hint="Mã in trên danh sách lớp hoặc do GVCN cung cấp"
          />
          <Input
            label="Số điện thoại phụ huynh đã đăng ký với GVCN"
            name="phone"
            type="tel"
            inputMode="tel"
            placeholder="0912 345 678"
            autoComplete="tel"
            size="lg"
            leftIcon={<Phone />}
            required
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (fieldErrors.phone) setFieldErrors((f) => ({ ...f, phone: undefined }));
            }}
            error={fieldErrors.phone}
          />
          {error && (
            <Callout tone="danger" compact>
              {error}
            </Callout>
          )}
          <Button type="submit" size="lg" fullWidth loading={login.isPending} loadingText="Đang đăng nhập…" className="h-12 text-base">
            Đăng nhập
          </Button>
        </form>
      </Card>

      <Callout tone="neutral" icon={<ShieldCheck />}>
        Thông tin trên cổng chỉ dành cho phụ huynh của học sinh. Cổng không dùng mật khẩu và không lưu mật khẩu; phiên đăng nhập tự hết hạn
        sau 7 ngày. Nếu chưa đăng nhập được, vui lòng liên hệ GVCN để kiểm tra số điện thoại đã đăng ký.
      </Callout>
    </div>
  );
}
