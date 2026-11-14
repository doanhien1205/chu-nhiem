/** Hiển thị mã thiết bị MỘT LẦN + hướng dẫn gửi dữ liệu bằng cURL. */
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { ClassDeviceWithToken } from '../../../shared/types';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Modal } from '../../components/ui/Modal';

function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* trình duyệt chặn clipboard – người dùng tự chọn */
    }
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <Button size="xs" variant="ghost" leftIcon={copied ? <Check /> : <Copy />} onClick={() => void copy()}>
          {copied ? 'Đã sao chép' : 'Sao chép'}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all text-slate-100 scrollbar-thin">{text}</pre>
    </div>
  );
}

export function TokenModal({ device, onClose }: { device: ClassDeviceWithToken | null; onClose: () => void }) {
  if (!device) return null;
  const origin = window.location.origin;
  const telemetry = `curl -X POST ${origin}/api/iot/telemetry -H "X-Device-Token: ${device.token}" -H "Content-Type: application/json" -d '{"metrics":{"temperature":28.5,"humidity":70,"noise":55,"co2":800}}'`;
  const checkin = `curl -X POST ${origin}/api/iot/checkin -H "X-Device-Token: ${device.token}" -H "Content-Type: application/json" -d '{"studentCode":"HS001"}'`;
  const ping = `curl ${origin}/api/iot/ping -H "X-Device-Token: ${device.token}"`;
  return (
    <Modal open onClose={onClose} size="lg" title={`Mã thiết bị: ${device.name}`} closeOnBackdrop={false} footer={<Button onClick={onClose}>Tôi đã lưu mã</Button>}>
      <div className="space-y-4">
        <Callout tone="warning" compact title="Mã chỉ hiển thị một lần">
          Hãy sao chép và cấu hình vào thiết bị ngay. Nếu mất mã, dùng "Cấp lại mã" (mã cũ sẽ hết hiệu lực).
        </Callout>
        <CopyBlock label="Mã thiết bị (X-Device-Token)" text={device.token} />
        <CopyBlock label="Gửi số liệu cảm biến" text={telemetry} />
        <CopyBlock label="Gửi check-in học sinh (theo mã học sinh)" text={checkin} />
        <CopyBlock label="Kiểm tra kết nối" text={ping} />
      </div>
    </Modal>
  );
}
