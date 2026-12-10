import { useState, type FormEvent } from 'react';
import type { Alert } from '../../../shared/types';
import { AlertSeverityBadge } from '../../components/AlertSeverityBadge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Textarea';

export interface DismissModalProps {
  alert: Alert | null;
  loading?: boolean;
  onConfirm: (alert: Alert, note: string) => void | Promise<void>;
  onClose: () => void;
}

/** Hộp thoại "Đã xử lý": ghi chú cách xử lý (đã gọi PH, đã trao đổi HS…). */
export function DismissModal({ alert, loading, onConfirm, onClose }: DismissModalProps) {
  const [note, setNote] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (alert) void onConfirm(alert, note.trim());
  };
  return (
    <Modal
      open={alert !== null}
      onClose={() => !loading && onClose()}
      size="md"
      title="Đánh dấu đã xử lý"
      description={alert ? `${alert.studentName} – ${alert.title}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Huỷ
          </Button>
          <Button type="submit" form="dismiss-alert-form" loading={loading}>
            Xác nhận đã xử lý
          </Button>
        </>
      }
    >
      <form id="dismiss-alert-form" onSubmit={submit} className="flex flex-col gap-3">
        {alert && (
          <div className="flex items-center gap-2 text-sm text-fg-muted">
            <AlertSeverityBadge severity={alert.severity} size="sm" />
            <span>{alert.detail}</span>
          </div>
        )}
        <Textarea
          label="Ghi chú xử lý"
          hint="Tuỳ chọn – vd: đã gọi điện phụ huynh ngày…, đã trao đổi với học sinh, đã giao bài ôn tập."
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          showCount
          data-autofocus
        />
        <p className="text-xs text-fg-subtle">Cảnh báo đã xử lý sẽ ẩn khỏi danh sách và huy hiệu; có thể xem lại bằng công tắc "Hiện đã xử lý" và khôi phục khi cần.</p>
      </form>
    </Modal>
  );
}
