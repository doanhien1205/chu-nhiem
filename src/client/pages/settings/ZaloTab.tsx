import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { BookOpenText, Copy, ExternalLink, Link2, MessageCircle, RefreshCw, Save } from 'lucide-react';
import type { Channel, ZaloStatus } from '../../../shared/types';
import { CHANNEL_LABEL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { useSettings, useZaloStatus } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { LoadingBlock } from '../../components/ui/Spinner';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDateTime } from '../../lib/format';
import { copyText } from '../messages/shared';
import { ZaloFollowersSection } from './ZaloFollowersSection';
import { ZaloZnsSection } from './ZaloZnsSection';
import { tokenExpired, useApplyZaloStatus } from './zaloShared';

// ---------------------------------------------------------------------
// Chọn kênh gửi
// ---------------------------------------------------------------------

interface ProviderOption {
  value: Channel;
  summary: string;
  pros: string;
  cons: string;
}

const PROVIDERS: ProviderOption[] = [
  {
    value: 'manual',
    summary: 'Ứng dụng tạo hàng chờ; bạn mở Zalo cá nhân theo đường dẫn, dán nội dung và gửi, rồi bấm “Đã gửi”.',
    pros: 'Không cần đăng ký OA/ứng dụng, không tốn phí, phù hợp giáo viên cá nhân.',
    cons: 'Gửi từng tin bằng tay; không có trạng thái gửi tự động.',
  },
  {
    value: 'mock',
    summary: 'Giả lập: mọi tin được đánh dấu “đã gửi” ngay, không gửi thật tới phụ huynh.',
    pros: 'Dùng để thử luồng soạn – gửi – lịch sử khi chưa có cấu hình thật.',
    cons: 'Không gửi gì cả; đừng quên đổi kênh khi dùng thật.',
  },
  {
    value: 'oa',
    summary: 'Gửi tin Tư vấn qua Zalo Official Account tới phụ huynh đã quan tâm OA.',
    pros: 'Tự động, miễn phí trong cửa sổ 48 giờ sau khi phụ huynh tương tác; có trạng thái gửi.',
    cons: 'Cần OA đã xác thực với gói Tăng trưởng/Toàn diện, ứng dụng trên developers.zalo.me liên kết OA; chỉ gửi được khi phụ huynh đã tương tác với OA trong 7 ngày gần nhất.',
  },
  {
    value: 'zns',
    summary: 'ZNS (nay gọi là ZBS Template Message): gửi tin theo mẫu đã duyệt tới số điện thoại, không cần phụ huynh quan tâm OA.',
    pros: 'Đến được mọi số điện thoại có Zalo, không phụ thuộc cửa sổ tương tác.',
    cons: 'Cần OA xác thực, từng mẫu tin phải được Zalo duyệt, tài khoản ZBS phải có số dư (tính phí theo tin).',
  },
];

function ProviderPicker({ value, onChange, pending }: { value: Channel; onChange: (c: Channel) => void; pending: boolean }) {
  return (
    <Card>
      <CardHeader icon={<MessageCircle />} title="Kênh gửi tin nhắn" description="Áp dụng cho mọi tin gửi từ trang Tin nhắn Zalo và nút “Gửi Zalo” ở Cảnh báo." />
      <div role="radiogroup" aria-label="Kênh gửi" className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {PROVIDERS.map((p) => {
          const checked = p.value === value;
          return (
            <label
              key={p.value}
              className={cn(
                'flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors',
                checked ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500 dark:bg-brand-950/40' : 'border-border hover:border-border-strong',
                pending && 'cursor-wait opacity-70',
              )}
            >
              <input type="radio" name="zalo-provider" value={p.value} checked={checked} disabled={pending} onChange={() => onChange(p.value)} className="mt-1 size-4 shrink-0 accent-brand-600" />
              <span className="min-w-0 text-sm">
                <span className="block font-semibold">{CHANNEL_LABEL[p.value]}</span>
                <span className="block text-fg-muted">{p.summary}</span>
                <span className="mt-1 block text-xs text-success-700 dark:text-success-200">+ {p.pros}</span>
                <span className="block text-xs text-warning-700 dark:text-warning-100">– {p.cons}</span>
              </span>
            </label>
          );
        })}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Cấu hình OA
// ---------------------------------------------------------------------

interface OaForm {
  appId: string;
  oaId: string;
  appSecret: string;
  oaSecretKey: string;
  accessToken: string;
  refreshToken: string;
}

function StatusItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function CopyableUrl({ label, url, hint }: { label: string; url: string; hint: string }) {
  const toast = useToast();
  return (
    <Input
      label={label}
      value={url}
      readOnly
      size="sm"
      className="font-mono text-xs"
      hint={hint}
      rightAddon={
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Sao chép"
          title="Sao chép"
          className="size-7"
          onClick={() => void copyText(url).then((ok) => (ok ? toast.success('Đã sao chép') : toast.error('Không sao chép được')))}
        >
          <Copy />
        </Button>
      }
    />
  );
}

function OaSection({ status }: { status: ZaloStatus }) {
  const toast = useToast();
  const applyStatus = useApplyZaloStatus();
  const settings = useSettings();
  const refetchStatus = useZaloStatus();
  const hasAppSecret = status.oa.hasAppSecret || settings.data?.zalo.oa.hasAppSecret === true;
  const hasOaSecretKey = status.oa.hasOaSecretKey || settings.data?.zalo.oa.hasOaSecretKey === true;

  const [form, setForm] = useState<OaForm>({ appId: status.oa.appId, oaId: status.oa.oaId, appSecret: '', oaSecretKey: '', accessToken: '', refreshToken: '' });
  const set = (patch: Partial<OaForm>) => setForm((f) => ({ ...f, ...patch }));

  const save = useMutation({
    mutationFn: (oa: NonNullable<ep.ZaloConfigBody['oa']>) => ep.updateZaloConfig({ oa }),
    onSuccess: (s) => {
      toast.success('Đã lưu cấu hình OA');
      set({ appSecret: '', oaSecretKey: '', accessToken: '', refreshToken: '' });
      return applyStatus(s);
    },
    onError: (e) => toast.error('Không lưu được cấu hình', { description: errorMessage(e) }),
  });

  const connect = useMutation({
    mutationFn: () => ep.getZaloOAuthUrl(),
    onSuccess: (r) => {
      const w = window.open(r.url, '_blank', 'noopener,noreferrer');
      if (w) toast.info('Đã mở trang cấp quyền Zalo', { description: 'Đăng nhập bằng tài khoản quản trị OA, cấp quyền rồi quay lại đây và bấm “Làm mới trạng thái”.', duration: 8000 });
      else toast.warning('Trình duyệt chặn cửa sổ mới', { description: 'Cho phép pop-up rồi thử lại.' });
    },
    onError: (e) => toast.error('Không tạo được liên kết OAuth', { description: errorMessage(e) }),
  });

  const refresh = useMutation({
    mutationFn: () => ep.refreshZaloToken(),
    onSuccess: (s) => {
      toast.success('Đã làm mới access token', { description: s.oa.expiresAt ? `Hạn mới: ${formatDateTime(s.oa.expiresAt)}` : undefined });
      return applyStatus(s);
    },
    onError: (e) => toast.error('Không làm mới được token', { description: errorMessage(e) }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const oa: NonNullable<ep.ZaloConfigBody['oa']> = {};
    if (form.appId.trim() !== status.oa.appId) oa.appId = form.appId.trim();
    if (form.oaId.trim() !== status.oa.oaId) oa.oaId = form.oaId.trim();
    if (form.appSecret.trim()) oa.appSecret = form.appSecret.trim();
    if (form.oaSecretKey.trim()) oa.oaSecretKey = form.oaSecretKey.trim();
    if (form.accessToken.trim()) oa.accessToken = form.accessToken.trim();
    if (form.refreshToken.trim()) oa.refreshToken = form.refreshToken.trim();
    if (Object.keys(oa).length === 0) {
      toast.info('Không có thay đổi để lưu');
      return;
    }
    save.mutate(oa);
  };

  const expired = tokenExpired(status.oa.expiresAt);

  return (
    <Card>
      <CardHeader
        icon={<Link2 />}
        title="Zalo Official Account (OA)"
        description="Dùng cho kênh OA và ZNS. Thông tin lấy từ ứng dụng trên developers.zalo.me đã liên kết với OA."
        actions={
          <Button size="sm" variant="ghost" leftIcon={<RefreshCw />} onClick={() => void refetchStatus.refetch()} loading={refetchStatus.isFetching}>
            Làm mới trạng thái
          </Button>
        }
      />

      <dl className="mb-4 grid grid-cols-2 gap-3 rounded-md border border-border bg-surface-muted p-3 md:grid-cols-4">
        <StatusItem label="OA">
          {status.oa.oaName ? <span className="font-medium">{status.oa.oaName}</span> : status.oa.oaId ? <span className="font-mono text-xs">{status.oa.oaId}</span> : <span className="text-fg-subtle">Chưa cấu hình</span>}
        </StatusItem>
        <StatusItem label="Access token">
          {status.oa.hasAccessToken ? (
            <span className="inline-flex flex-wrap items-center gap-1">
              <Badge tone={expired ? 'danger' : 'success'} size="sm" dot>
                {expired ? 'Hết hạn' : 'Có'}
              </Badge>
              {status.oa.expiresAt && <span className="text-xs text-fg-muted tabular-nums">đến {formatDateTime(status.oa.expiresAt)}</span>}
            </span>
          ) : (
            <Badge tone="neutral" size="sm">
              Chưa có
            </Badge>
          )}
        </StatusItem>
        <StatusItem label="Refresh token">
          <Badge tone={status.oa.hasRefreshToken ? 'success' : 'neutral'} size="sm">
            {status.oa.hasRefreshToken ? 'Có (tự làm mới)' : 'Chưa có'}
          </Badge>
        </StatusItem>
        <StatusItem label="Khoá bí mật">
          <span className="inline-flex flex-wrap gap-1">
            <Badge tone={hasAppSecret ? 'success' : 'neutral'} size="sm">
              App Secret: {hasAppSecret ? 'đã lưu' : 'chưa'}
            </Badge>
            <Badge tone={hasOaSecretKey ? 'success' : 'neutral'} size="sm">
              OA Secret Key: {hasOaSecretKey ? 'đã lưu' : 'chưa'}
            </Badge>
          </span>
        </StatusItem>
      </dl>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input label="App ID" value={form.appId} onChange={(e) => set({ appId: e.target.value })} className="font-mono" placeholder="VD: 1234567890123456789" autoComplete="off" />
          <Input
            label="App Secret"
            type="password"
            value={form.appSecret}
            onChange={(e) => set({ appSecret: e.target.value })}
            placeholder={hasAppSecret ? '•••••••• (đã lưu – nhập để thay)' : 'Dán App Secret Key'}
            autoComplete="new-password"
            hint="Chỉ gửi lên khi bạn nhập giá trị mới; không hiển thị lại."
          />
          <Input label="OA ID" value={form.oaId} onChange={(e) => set({ oaId: e.target.value })} className="font-mono" placeholder="ID của Official Account" autoComplete="off" />
          <Input
            label="OA Secret Key (dùng xác thực webhook)"
            type="password"
            value={form.oaSecretKey}
            onChange={(e) => set({ oaSecretKey: e.target.value })}
            placeholder={hasOaSecretKey ? '•••••••• (đã lưu – nhập để thay)' : 'Lấy ở mục Webhook của ứng dụng'}
            autoComplete="new-password"
            hint="Máy chủ dùng khoá này để kiểm tra chữ ký các sự kiện Zalo gửi tới webhook."
          />
          <Input
            label="Access token (tuỳ chọn)"
            type="password"
            value={form.accessToken}
            onChange={(e) => set({ accessToken: e.target.value })}
            placeholder="Chỉ cần khi nhập tay thay vì kết nối OAuth"
            autoComplete="off"
            hint="Token nhập tay được coi như còn hạn ~24 giờ."
          />
          <Input label="Refresh token (tuỳ chọn)" type="password" value={form.refreshToken} onChange={(e) => set({ refreshToken: e.target.value })} placeholder="Để tự làm mới access token" autoComplete="off" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" leftIcon={<Save />} loading={save.isPending}>
            Lưu cấu hình OA
          </Button>
          <Button type="button" variant="secondary" leftIcon={<ExternalLink />} onClick={() => connect.mutate()} loading={connect.isPending} disabled={!status.oa.appId && !form.appId.trim()}>
            Kết nối với Zalo (OAuth)
          </Button>
          <Button type="button" variant="secondary" leftIcon={<RefreshCw />} onClick={() => refresh.mutate()} loading={refresh.isPending} disabled={!status.oa.hasRefreshToken}>
            Làm mới token
          </Button>
        </div>
      </form>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <CopyableUrl label="OAuth redirect URI" url={status.oa.redirectUri} hint="Khai báo trong mục Official Account › Cài đặt OAuth của ứng dụng (phải là địa chỉ công khai HTTPS)." />
        <CopyableUrl label="Webhook URL" url={status.oa.webhookUrl} hint="Khai báo trong mục Webhook của ứng dụng để nhận sự kiện quan tâm/tin nhắn từ phụ huynh." />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Hướng dẫn
// ---------------------------------------------------------------------

function ZaloGuide() {
  const ext = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-brand-600 hover:underline">
      {label}
      <ExternalLink className="size-3" aria-hidden="true" />
    </a>
  );
  return (
    <Callout tone="neutral" icon={<BookOpenText />} title="Hướng dẫn thiết lập Zalo OA / ZNS (theo tài liệu Zalo 2026)">
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>
          Tạo hoặc đăng nhập Official Account tại {ext('https://oa.zalo.me', 'oa.zalo.me')}; hoàn tất <strong>xác thực OA</strong> (hồ sơ tổ chức/trường) và đăng ký gói{' '}
          <strong>Tăng trưởng</strong> hoặc <strong>Toàn diện</strong> – điều kiện để liên kết ứng dụng và gửi tin qua API.
        </li>
        <li>
          Tạo ứng dụng tại {ext('https://developers.zalo.me', 'developers.zalo.me')}: lấy <strong>App ID</strong>, <strong>App Secret Key</strong>; trong mục Official Account API liên kết OA và khai
          báo <strong>OAuth redirect URI</strong> ở trên; bật <strong>Webhook</strong> với URL ở trên và lấy <strong>OA Secret Key</strong>. Ứng dụng phải ở trạng thái “Live”.
        </li>
        <li>Nhập App ID, App Secret, OA ID, OA Secret Key rồi Lưu; bấm “Kết nối với Zalo (OAuth)”, đăng nhập bằng tài khoản quản trị OA để nhận access/refresh token (ứng dụng tự làm mới khi hết hạn).</li>
        <li>Mời phụ huynh quan tâm OA (quét mã QR của OA); bấm “Đồng bộ người quan tâm”, ứng dụng ghép với phụ huynh theo số điện thoại; trường hợp không khớp thì ghép tay.</li>
        <li>
          <strong>Tin Tư vấn (kênh OA)</strong> chỉ gửi được khi phụ huynh đã tương tác với OA trong <strong>7 ngày</strong> gần nhất; miễn phí trong <strong>48 giờ</strong> đầu sau tương tác, ngoài
          khung đó tính phí theo gói.
        </li>
        <li>
          <strong>ZNS</strong> nay là <strong>ZBS Template Message</strong>: gửi theo số điện thoại, cần mẫu tin được Zalo duyệt (khai báo mã mẫu và ánh xạ tham số trong Tin nhắn › Mẫu tin nhắn) và
          tài khoản ZBS có số dư; có phí theo tin.
        </li>
        <li>
          Giáo viên cá nhân không có OA: chọn kênh <strong>“Gửi thủ công qua Zalo cá nhân”</strong> – không cần đăng ký gì, ứng dụng tạo hàng chờ kèm đường dẫn mở Zalo và nội dung để dán.
        </li>
      </ol>
      <p className="mt-2 text-xs">
        Webhook URL: <code className="font-mono">&lt;PUBLIC_BASE_URL&gt;/api/zalo/webhook</code> · OAuth redirect: <code className="font-mono">&lt;PUBLIC_BASE_URL&gt;/api/zalo/oauth/callback</code>{' '}
        (PUBLIC_BASE_URL là địa chỉ công khai HTTPS của máy chủ chạy ứng dụng, cấu hình bằng biến môi trường).
      </p>
    </Callout>
  );
}

// ---------------------------------------------------------------------
// Tab Zalo
// ---------------------------------------------------------------------

export function ZaloTab() {
  const toast = useToast();
  const status = useZaloStatus();
  const applyStatus = useApplyZaloStatus();

  const setProvider = useMutation({
    mutationFn: (provider: Channel) => ep.updateZaloConfig({ provider }),
    onSuccess: (s, provider) => {
      toast.success(`Đã chọn kênh: ${CHANNEL_LABEL[provider]}`);
      return applyStatus(s);
    },
    onError: (e) => toast.error('Không đổi được kênh', { description: errorMessage(e) }),
  });

  if (status.isPending) return <LoadingBlock label="Đang đọc cấu hình Zalo…" />;
  if (status.isError) return <ErrorState error={status.error} title="Không đọc được cấu hình Zalo" onRetry={() => void status.refetch()} retrying={status.isFetching} />;
  const s = status.data;

  return (
    <div className="flex flex-col gap-4">
      <ProviderPicker value={s.provider} onChange={(c) => setProvider.mutate(c)} pending={setProvider.isPending} />
      {(s.provider === 'oa' || s.provider === 'zns') && !s.oa.configured && (
        <Callout tone="warning" compact title="Kênh đã chọn cần cấu hình OA">
          Nhập App ID, App Secret, OA ID và kết nối OAuth bên dưới; trước khi hoàn tất, tin gửi đi sẽ báo lỗi.
        </Callout>
      )}
      <OaSection key={`${s.oa.appId}|${s.oa.oaId}`} status={s} />
      <ZaloGuide />
      <ZaloFollowersSection status={s} />
      <ZaloZnsSection status={s} />
    </div>
  );
}
