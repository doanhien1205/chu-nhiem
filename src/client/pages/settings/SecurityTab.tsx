import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Database, Eye, EyeOff, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { version as APP_VERSION } from '../../../../package.json';
import * as ep from '../../api/endpoints';
import { useSettings } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { LoadingBlock } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';

function EyeToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex size-7 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg"
      aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      aria-pressed={shown}
      tabIndex={-1}
    >
      {shown ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
    </button>
  );
}

export function SecurityTab() {
  const qc = useQueryClient();
  const toast = useToast();
  const settings = useSettings();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [removeOpen, setRemoveOpen] = useState(false);

  const afterChange = () => Promise.all([qc.invalidateQueries({ queryKey: keys.settings() }), qc.invalidateQueries({ queryKey: keys.auth() })]);

  const save = useMutation({
    mutationFn: (body: ep.PasswordUpdateBody) => ep.updatePassword(body),
    onSuccess: () => afterChange(),
  });

  if (settings.isPending) return <LoadingBlock label="Đang tải cài đặt…" />;
  if (settings.isError) return <ErrorState error={settings.error} title="Không tải được cài đặt" onRetry={() => void settings.refetch()} retrying={settings.isFetching} />;

  const { hasPassword, passwordFromEnv } = settings.data.security;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (hasPassword && !current) errs.current = 'Nhập mật khẩu hiện tại';
    if (next.length < 4) errs.next = 'Mật khẩu ít nhất 4 ký tự';
    if (next.length > 200) errs.next = 'Mật khẩu tối đa 200 ký tự';
    if (confirm !== next) errs.confirm = 'Mật khẩu nhập lại không khớp';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    try {
      await save.mutateAsync({ current: hasPassword ? current : undefined, next });
      toast.success(hasPassword ? 'Đã đổi mật khẩu' : 'Đã đặt mật khẩu', { description: 'Từ lần mở sau, ứng dụng sẽ yêu cầu đăng nhập.' });
      setCurrent('');
      setNext('');
      setConfirm('');
      setErrors({});
    } catch (err) {
      toast.error('Không lưu được mật khẩu', { description: errorMessage(err) });
    }
  };

  const removePassword = async () => {
    try {
      await save.mutateAsync({ current, next: '' });
      toast.success('Đã bỏ mật khẩu', { description: 'Ứng dụng không còn yêu cầu đăng nhập.' });
      setRemoveOpen(false);
      setCurrent('');
      setNext('');
      setConfirm('');
      setErrors({});
    } catch (err) {
      toast.error('Không bỏ được mật khẩu', { description: errorMessage(err) });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          icon={<KeyRound />}
          title="Mật khẩu đăng nhập"
          description="Bảo vệ ứng dụng khi máy dùng chung hoặc chạy trên máy chủ nhỏ trong trường."
          actions={
            <Badge tone={hasPassword ? 'success' : 'neutral'} dot>
              {hasPassword ? 'Đang bật' : 'Chưa đặt'}
            </Badge>
          }
        />
        {passwordFromEnv ? (
          <Callout tone="info" title="Mật khẩu đang được đặt qua biến môi trường APP_PASSWORD">
            Để đổi hoặc bỏ mật khẩu, hãy sửa biến <code className="font-mono">APP_PASSWORD</code> (tệp <code className="font-mono">.env</code> hoặc cấu hình dịch vụ) rồi khởi động lại ứng dụng. Không thể
            thay đổi từ giao diện này.
          </Callout>
        ) : (
          <form onSubmit={(e) => void submit(e)} noValidate className="flex max-w-md flex-col gap-4">
            {hasPassword && (
              <Input
                label="Mật khẩu hiện tại"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                value={current}
                onChange={(e) => {
                  setCurrent(e.target.value);
                  setErrors((er) => ({ ...er, current: undefined }));
                }}
                error={errors.current}
                rightAddon={<EyeToggle shown={show} onToggle={() => setShow((s) => !s)} />}
              />
            )}
            <Input
              label={hasPassword ? 'Mật khẩu mới' : 'Mật khẩu'}
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              value={next}
              onChange={(e) => {
                setNext(e.target.value);
                setErrors((er) => ({ ...er, next: undefined }));
              }}
              error={errors.next}
              hint="Ít nhất 4 ký tự. Nên dùng mật khẩu riêng, không trùng mật khẩu tài khoản khác."
              rightAddon={<EyeToggle shown={show} onToggle={() => setShow((s) => !s)} />}
            />
            <Input
              label="Nhập lại mật khẩu"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setErrors((er) => ({ ...er, confirm: undefined }));
              }}
              error={errors.confirm}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" loading={save.isPending && !removeOpen}>
                {hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}
              </Button>
              {hasPassword && (
                <Button type="button" variant="ghost" leftIcon={<Trash2 />} onClick={() => setRemoveOpen(true)} disabled={save.isPending}>
                  Bỏ mật khẩu
                </Button>
              )}
            </div>
          </form>
        )}
        <p className="mt-4 text-xs text-fg-muted">
          Quên mật khẩu: đặt biến môi trường <code className="font-mono">APP_PASSWORD</code> tạm thời hoặc xoá khoá <code className="font-mono">app.security</code> trong bảng{' '}
          <code className="font-mono">settings</code> của cơ sở dữ liệu rồi khởi động lại.
        </p>
      </Card>

      <Callout tone="warning" icon={<ShieldCheck />} title="Dữ liệu cá nhân của học sinh và phụ huynh">
        <ul className="list-disc space-y-0.5 pl-4">
          <li>Số điện thoại, Zalo của phụ huynh chỉ dùng để liên lạc về việc học của học sinh; không chia sẻ cho bên thứ ba.</li>
          <li>Tệp Excel xuất ra chứa dữ liệu cá nhân – hãy xoá sau khi dùng và không gửi qua kênh không an toàn.</li>
          <li>Token Zalo OA được lưu trong cơ sở dữ liệu cục bộ; không chia sẻ tệp dữ liệu khi chưa xoá cấu hình Zalo.</li>
          <li>Nên đặt mật khẩu nếu máy tính dùng chung hoặc ứng dụng chạy trên mạng nội bộ của trường.</li>
        </ul>
      </Callout>

      <Card>
        <CardHeader icon={<Database />} title="Thông tin ứng dụng & sao lưu" />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-fg-muted">Ứng dụng</dt>
          <dd>Sổ chủ nhiệm – quản lý lớp THCS theo Thông tư 22/2021/TT-BGDĐT và Thông tư 19/2025/TT-BGDĐT</dd>
          <dt className="text-fg-muted">Phiên bản</dt>
          <dd className="tabular-nums">{APP_VERSION}</dd>
          <dt className="text-fg-muted">Lưu trữ</dt>
          <dd>
            Toàn bộ dữ liệu nằm trong một tệp SQLite cục bộ: <code className="font-mono">data/chu-nhiem.db</code> trong thư mục ứng dụng.
          </dd>
          <dt className="text-fg-muted">Sao lưu</dt>
          <dd>
            Sao chép tệp <code className="font-mono">data/chu-nhiem.db</code> (khi ứng dụng đã tắt) sang ổ USB/đám mây định kì, nhất là trước khi cập nhật ứng dụng hoặc cuối mỗi học kì. Khôi
            phục bằng cách chép tệp trở lại rồi khởi động ứng dụng.
          </dd>
        </dl>
      </Card>

      <ConfirmDialog
        open={removeOpen}
        tone="danger"
        title="Bỏ mật khẩu đăng nhập?"
        description="Ai mở được địa chỉ ứng dụng cũng xem và sửa được dữ liệu lớp. Cần nhập đúng mật khẩu hiện tại để xác nhận."
        confirmLabel="Bỏ mật khẩu"
        loading={save.isPending}
        onConfirm={removePassword}
        onCancel={() => setRemoveOpen(false)}
      >
        <Input
          label="Mật khẩu hiện tại"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          error={!current ? 'Nhập mật khẩu hiện tại' : undefined}
        />
      </ConfirmDialog>
    </div>
  );
}
