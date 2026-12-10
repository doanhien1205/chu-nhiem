/** Thẻ "Thiết bị & IoT": bảng thiết bị, thêm/sửa/xoá, cấp lại mã, xem camera / số liệu cảm biến. */
import { useState } from 'react';
import { Eye, KeyRound, Pencil, Plus, Trash2, Webcam } from 'lucide-react';
import type { ClassDevice, ClassDeviceWithToken } from '../../../shared/types';
import { DEVICE_KIND_LABEL, STREAM_TYPE_LABEL } from '../../../shared/labels';
import { useDeleteDevice, useDevices, useRegenerateDeviceToken } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { formatDateTime } from '../../lib/format';
import { DeviceFormModal } from './DeviceFormModal';
import { formatMetric, metricLabel } from './metrics';
import { TokenModal } from './TokenModal';

export function DevicesTab({ classId, onView }: { classId: number; onView: (id: number) => void }) {
  const q = useDevices(classId);
  const del = useDeleteDevice(classId);
  const regen = useRegenerateDeviceToken(classId);
  const toast = useToast();
  const [form, setForm] = useState<{ open: boolean; device: ClassDevice | null }>({ open: false, device: null });
  const [token, setToken] = useState<ClassDeviceWithToken | null>(null);
  const [toDelete, setToDelete] = useState<ClassDevice | null>(null);
  const [toRegen, setToRegen] = useState<ClassDevice | null>(null);

  const columns: ReadonlyArray<Column<ClassDevice>> = [
    {
      key: 'name',
      header: 'Thiết bị',
      cell: (d) => (
        <div className="min-w-0">
          <p className="font-medium">{d.name}</p>
          <p className="text-xs text-fg-muted">
            {DEVICE_KIND_LABEL[d.kind]} · mã {d.tokenMasked}
          </p>
        </div>
      ),
    },
    {
      key: 'stream',
      header: 'Luồng',
      hideBelow: 'lg',
      cell: (d) => (d.streamType ? <span className="text-sm">{STREAM_TYPE_LABEL[d.streamType].split(' (')[0]}</span> : <span className="text-fg-subtle">—</span>),
    },
    {
      key: 'pos',
      header: 'Vị trí (x, y, z, góc)',
      hideBelow: 'md',
      nowrap: true,
      cell: (d) => (
        <span className="text-xs tabular text-fg-muted">
          {d.position.x}, {d.position.y}, {d.position.z}, {d.position.ry}°
        </span>
      ),
    },
    {
      key: 'active',
      header: 'Hoạt động',
      cell: (d) => (
        <Badge tone={d.isActive ? 'success' : 'neutral'} dot size="sm">
          {d.isActive ? 'Bật' : 'Tắt'}
        </Badge>
      ),
    },
    { key: 'seen', header: 'Gửi lần cuối', nowrap: true, hideBelow: 'sm', cell: (d) => (d.lastSeenAt ? formatDateTime(d.lastSeenAt) : <span className="text-fg-subtle">Chưa</span>) },
    {
      key: 'latest',
      header: 'Số liệu mới nhất',
      hideBelow: 'md',
      cell: (d) =>
        d.latestReading ? (
          <div className="flex max-w-72 flex-wrap gap-1">
            {Object.entries(d.latestReading.metrics)
              .slice(0, 5)
              .map(([k, v]) => (
                <Badge key={k} size="sm" tone="info">
                  {metricLabel(k)}: {formatMetric(k, v)}
                </Badge>
              ))}
          </div>
        ) : (
          <span className="text-fg-subtle">—</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (d) => (
        <div className="flex justify-end gap-1">
          <Button size="icon-sm" variant="ghost" title={d.kind === 'camera' ? 'Xem camera' : 'Xem số liệu'} aria-label={`Xem ${d.name}`} onClick={() => onView(d.id)}>
            {d.kind === 'camera' ? <Webcam /> : <Eye />}
          </Button>
          <Button size="icon-sm" variant="ghost" title="Sửa" aria-label={`Sửa ${d.name}`} onClick={() => setForm({ open: true, device: d })}>
            <Pencil />
          </Button>
          <Button size="icon-sm" variant="ghost" title="Cấp lại mã" aria-label={`Cấp lại mã ${d.name}`} onClick={() => setToRegen(d)}>
            <KeyRound />
          </Button>
          <Button size="icon-sm" variant="ghost" title="Xoá" aria-label={`Xoá ${d.name}`} className="text-danger-600" onClick={() => setToDelete(d)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">Thiết bị gửi dữ liệu qua <code>/api/iot/*</code> với header <code>X-Device-Token</code>. Camera/cảm biến hiện trong lớp học 3D theo toạ độ.</p>
        <Button size="sm" leftIcon={<Plus />} onClick={() => setForm({ open: true, device: null })}>
          Thêm thiết bị
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={q.data ?? []}
        rowKey={(d) => d.id}
        loading={q.isPending}
        emptyTitle="Chưa có thiết bị"
        emptyDescription="Thêm camera, cảm biến nhiệt độ/độ ẩm/CO₂ hoặc đầu đọc thẻ để ghi nhận check-in tự động."
        emptyIcon={<Webcam />}
      />
      <DeviceFormModal open={form.open} device={form.device} classId={classId} onClose={() => setForm({ open: false, device: null })} onCreated={setToken} />
      <TokenModal device={token} onClose={() => setToken(null)} />
      <ConfirmDialog
        open={toRegen !== null}
        title={`Cấp lại mã cho ${toRegen?.name ?? ''}?`}
        description="Mã cũ hết hiệu lực ngay; thiết bị cần cấu hình mã mới mới gửi được dữ liệu."
        confirmLabel="Cấp lại mã"
        loading={regen.isPending}
        onCancel={() => setToRegen(null)}
        onConfirm={async () => {
          if (!toRegen) return;
          try {
            const d = await regen.mutateAsync(toRegen.id);
            setToRegen(null);
            setToken(d);
          } catch (e) {
            toast.error('Không cấp lại được mã', { description: errorMessage(e) });
          }
        }}
      />
      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title={`Xoá thiết bị ${toDelete?.name ?? ''}?`}
        description="Số liệu cảm biến của thiết bị bị xoá theo; lượt check-in đã ghi vẫn được giữ."
        confirmLabel="Xoá"
        loading={del.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await del.mutateAsync(toDelete.id);
            toast.success(`Đã xoá ${toDelete.name}`);
            setToDelete(null);
          } catch (e) {
            toast.error('Không xoá được', { description: errorMessage(e) });
          }
        }}
      />
    </div>
  );
}
