import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, ExternalLink, Globe, QrCode, Save, ShieldAlert } from 'lucide-react';
import type { PortalSettings } from '../../../shared/types';
import { usePortalSettings, useUpdatePortalSettings } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { LoadingBlock } from '../../components/ui/Spinner';
import { Switch } from '../../components/ui/Switch';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { copyText } from '../messages/shared';

type ShareKey = 'showSeating' | 'showScores' | 'showAttendance' | 'showViolations' | 'showFund' | 'showAnnouncements';
const SHARE_ITEMS: ReadonlyArray<{ key: ShareKey; label: string; description: string }> = [
  { key: 'showScores', label: 'Điểm & kết quả học tập', description: 'ĐTB môn học kì hiện tại, mức học tập và rèn luyện của con.' },
  { key: 'showAttendance', label: 'Chuyên cần', description: 'Số buổi nghỉ có phép / không phép và các buổi nghỉ gần đây.' },
  { key: 'showViolations', label: 'Vi phạm', description: 'Các vi phạm nội quy gần đây và biện pháp xử lý.' },
  { key: 'showSeating', label: 'Chỗ ngồi', description: 'Sơ đồ lớp 3D với vị trí của con (bạn khác ẩn danh bằng chữ cái đầu).' },
  { key: 'showFund', label: 'Quỹ lớp', description: 'Các khoản thu của con và số dư quỹ lớp.' },
  { key: 'showAnnouncements', label: 'Thông báo lớp', description: 'Thông báo còn hiệu lực của GVCN.' },
];

export function PortalTab() {
  const q = usePortalSettings();
  if (q.isPending) return <LoadingBlock label="Đang tải cài đặt cổng phụ huynh…" />;
  if (q.isError) return <ErrorState error={q.error} title="Không tải được cài đặt cổng phụ huynh" onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  return <PortalForm key={q.dataUpdatedAt} settings={q.data} />;
}

function PortalForm({ settings }: { settings: PortalSettings }) {
  const toast = useToast();
  const update = useUpdatePortalSettings();
  const [form, setForm] = useState<PortalSettings>(settings);
  const [qr, setQr] = useState<string | null>(null);
  const portalUrl = `${window.location.origin}/phu-huynh`;
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(settings), [form, settings]);
  const set = <K extends keyof PortalSettings>(k: K, v: PortalSettings[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(portalUrl, { width: 240, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [portalUrl]);

  const submit = async () => {
    try {
      await update.mutateAsync(form);
      toast.success('Đã lưu cài đặt cổng phụ huynh', { description: form.enabled ? 'Cổng đang bật.' : 'Cổng đang tắt – phụ huynh không đăng nhập được.' });
    } catch (e) {
      toast.error('Không lưu được', { description: errorMessage(e) });
    }
  };

  const copy = async () => {
    if (await copyText(portalUrl)) toast.success('Đã sao chép đường dẫn cổng');
    else toast.error('Không sao chép được – hãy chọn và sao chép thủ công');
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader icon={<Globe />} title="Cổng phụ huynh" description="Cho phép phụ huynh tự xem thông tin của con trên điện thoại." />
        <div className="mt-4 flex flex-col gap-4">
          <Switch
            checked={form.enabled}
            onCheckedChange={(v) => set('enabled', v)}
            label="Bật cổng phụ huynh"
            description="Khi tắt, mọi phụ huynh không đăng nhập được và thấy thông báo “GVCN chưa bật cổng phụ huynh”."
          />
          <fieldset className="rounded-lg border border-border p-4" disabled={!form.enabled}>
            <legend className="px-1 text-sm font-medium">Nội dung chia sẻ</legend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {SHARE_ITEMS.map((it) => (
                <Switch key={it.key} size="sm" checked={form[it.key]} onCheckedChange={(v) => set(it.key, v)} label={it.label} description={it.description} disabled={!form.enabled} />
              ))}
            </div>
          </fieldset>
          <fieldset className="rounded-lg border border-border p-4" disabled={!form.enabled}>
            <legend className="px-1 text-sm font-medium">Tương tác</legend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Switch
                size="sm"
                checked={form.allowLeaveRequests}
                onCheckedChange={(v) => set('allowLeaveRequests', v)}
                label="Cho phép gửi đơn xin phép"
                description="Đơn mới vào mục Sổ chủ nhiệm › Xin phép để GVCN duyệt."
                disabled={!form.enabled}
              />
              <Switch
                size="sm"
                checked={form.allowFeedback}
                onCheckedChange={(v) => set('allowFeedback', v)}
                label="Cho phép góp ý / phản ánh"
                description="Góp ý được ghi vào nhật ký liên lạc (kênh Cổng phụ huynh)."
                disabled={!form.enabled}
              />
            </div>
          </fieldset>
          <Textarea
            label="Lời nhắn hiển thị trên cổng"
            rows={3}
            value={form.welcomeMessage}
            onChange={(e) => set('welcomeMessage', e.target.value)}
            maxLength={1000}
            showCount
            placeholder="VD: Kính chào quý phụ huynh lớp 7A. Mọi thắc mắc xin liên hệ GVCN qua Zalo…"
          />
          <div className="flex items-center justify-end gap-2">
            {dirty && <span className="text-xs text-warning-700">Có thay đổi chưa lưu</span>}
            <Button leftIcon={<Save />} onClick={() => void submit()} loading={update.isPending} disabled={!dirty}>
              Lưu cài đặt
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon={<QrCode />} title="Chia sẻ với phụ huynh" description="Gửi đường dẫn hoặc mã QR vào nhóm Zalo lớp, in lên giấy mời họp phụ huynh." />
        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-2">
            {qr ? (
              <img src={qr} alt={`Mã QR tới ${portalUrl}`} width={180} height={180} className="rounded-md border border-border bg-white p-1" />
            ) : (
              <div className="flex size-[180px] items-center justify-center rounded-md border border-dashed border-border text-xs text-fg-muted">Đang tạo mã QR…</div>
            )}
            {qr && (
              <a href={qr} download="cong-phu-huynh-qr.png" className="text-xs">
                Tải ảnh QR
              </a>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Input
              label="Đường dẫn cổng"
              readOnly
              value={portalUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono"
              rightAddon={
                <Button size="icon-sm" variant="ghost" aria-label="Sao chép đường dẫn" onClick={() => void copy()}>
                  <Copy />
                </Button>
              }
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" leftIcon={<Copy />} onClick={() => void copy()}>
                Sao chép
              </Button>
              <Button variant="secondary" leftIcon={<ExternalLink />} onClick={() => window.open(portalUrl, '_blank', 'noopener')}>
                Xem thử cổng
              </Button>
            </div>
            <div className="rounded-md bg-surface-muted p-3 text-sm">
              <p className="font-medium">Hướng dẫn phụ huynh đăng nhập</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-fg-muted">
                <li>Mở đường dẫn trên hoặc quét mã QR bằng điện thoại.</li>
                <li>
                  Nhập <strong>mã học sinh</strong> của con (xem ở danh sách học sinh).
                </li>
                <li>
                  Nhập <strong>số điện thoại</strong> phụ huynh đã khai báo với GVCN (SĐT hoặc SĐT Zalo trong hồ sơ học sinh).
                </li>
              </ol>
              <p className="mt-1 text-xs text-fg-subtle">Nhập sai quá 5 lần trong 15 phút sẽ bị tạm khoá. Phiên đăng nhập có hiệu lực 7 ngày.</p>
            </div>
            {!form.enabled && (
              <Callout tone="warning" compact>
                Cổng đang tắt – hãy bật và lưu trước khi gửi đường dẫn cho phụ huynh.
              </Callout>
            )}
          </div>
        </div>
      </Card>

      <Callout tone="warning" icon={<ShieldAlert />} title="Bảo vệ dữ liệu cá nhân">
        Cổng chỉ hiển thị thông tin của chính con mình, không hiển thị tên hay điểm của học sinh khác. Tuy vậy, chỉ chia sẻ những mục cần thiết, đảm bảo
        SĐT phụ huynh trong hồ sơ chính xác, và nhắc phụ huynh không chia sẻ mã học sinh cho người khác. Ứng dụng cần được truy cập qua mạng mà phụ huynh
        vào được (vd tên miền/HTTPS) thì đường dẫn mới dùng được bên ngoài trường.
      </Callout>
    </div>
  );
}
