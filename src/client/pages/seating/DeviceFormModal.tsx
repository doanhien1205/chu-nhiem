/** Modal thêm/sửa thiết bị (deviceInputSchema). Thêm mới → máy chủ trả mã thiết bị (hiện một lần). */
import { useEffect, useState, type FormEvent } from 'react';
import type { ClassDevice, ClassDeviceWithToken, DeviceKind, DevicePosition, StreamType } from '../../../shared/types';
import { DEVICE_KIND_LABEL, STREAM_TYPE_LABEL } from '../../../shared/labels';
import { deviceInputSchema } from '../../../shared/schemas';
import type { DeviceBody } from '../../api/endpoints';
import { useCreateDevice, useUpdateDevice } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';

const KIND_OPTIONS: ReadonlyArray<SelectOption<DeviceKind>> = (Object.keys(DEVICE_KIND_LABEL) as DeviceKind[]).map((v) => ({ value: v, label: DEVICE_KIND_LABEL[v] }));
const STREAM_OPTIONS: ReadonlyArray<SelectOption<string>> = (Object.keys(STREAM_TYPE_LABEL) as StreamType[]).map((v) => ({
  value: v === '' ? 'none' : v,
  label: STREAM_TYPE_LABEL[v],
}));
const FORM_ID = 'device-form';

interface Draft {
  kind: DeviceKind;
  name: string;
  streamUrl: string;
  streamType: StreamType;
  position: DevicePosition;
  isActive: boolean;
  note: string;
}

const DEFAULT_POS: Record<DeviceKind, DevicePosition> = {
  camera: { x: 0, y: 2.8, z: 4, ry: 0 },
  sensor: { x: 2.5, y: 2.2, z: 0, ry: 0 },
  rfid: { x: 0, y: 1.3, z: 0, ry: 0 },
  other: { x: 0, y: 2.5, z: 0, ry: 0 },
};

function fromDevice(d: ClassDevice | null | undefined): Draft {
  if (!d) return { kind: 'camera', name: '', streamUrl: '', streamType: '', position: DEFAULT_POS.camera, isActive: true, note: '' };
  return { kind: d.kind, name: d.name, streamUrl: d.streamUrl, streamType: d.streamType, position: { ...d.position }, isActive: d.isActive, note: d.note };
}

export function DeviceFormModal({
  open,
  onClose,
  classId,
  device,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  classId: number;
  device?: ClassDevice | null;
  onCreated?: (d: ClassDeviceWithToken) => void;
}) {
  const create = useCreateDevice(classId);
  const update = useUpdateDevice(classId);
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => fromDevice(device));
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(device);
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (open) {
      setDraft(fromDevice(device));
      setError(null);
    }
  }, [open, device]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setPos = (k: keyof DevicePosition, v: number | null) => setDraft((d) => ({ ...d, position: { ...d.position, [k]: v ?? 0 } }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const body: DeviceBody = { ...draft, name: draft.name.trim(), streamUrl: draft.streamUrl.trim() };
    const parsed = deviceInputSchema.safeParse(body);
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join('; '));
      return;
    }
    try {
      if (device) {
        await update.mutateAsync({ id: device.id, body });
        toast.success(`Đã lưu thiết bị ${body.name}`);
      } else {
        const created = await create.mutateAsync(body);
        toast.success(`Đã thêm thiết bị ${created.name}`);
        onCreated?.(created);
      }
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const hasStream = draft.kind === 'camera' || draft.kind === 'other';

  return (
    <Modal
      open={open}
      onClose={() => !pending && onClose()}
      size="lg"
      title={isEdit ? 'Sửa thiết bị' : 'Thêm thiết bị'}
      description="Camera, cảm biến môi trường hoặc đầu đọc thẻ đặt trong lớp."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form={FORM_ID} loading={pending}>
            {isEdit ? 'Lưu' : 'Thêm thiết bị'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <Select
            label="Loại"
            options={KIND_OPTIONS}
            value={draft.kind}
            onValueChange={(v) => {
              if (!v) return;
              setDraft((d) => ({ ...d, kind: v, position: isEdit ? d.position : DEFAULT_POS[v] }));
            }}
          />
          <Input label="Tên thiết bị" value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={100} required placeholder="vd Camera cuối lớp" data-autofocus />
        </div>
        {hasStream && (
          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
            <Select
              label="Kiểu luồng"
              options={STREAM_OPTIONS}
              value={draft.streamType === '' ? 'none' : draft.streamType}
              onValueChange={(v) => set('streamType', (v === 'none' || v === '' ? '' : v) as StreamType)}
            />
            <Input
              label="Địa chỉ luồng"
              value={draft.streamUrl}
              onChange={(e) => set('streamUrl', e.target.value)}
              placeholder={draft.streamType === 'hls' ? 'https://…/index.m3u8' : draft.streamType === 'rtsp' ? 'rtsp://…' : 'https://…'}
              maxLength={1000}
            />
          </div>
        )}
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Vị trí trong lớp (mét)</legend>
          <p className="mb-2 text-xs text-fg-muted">
            Gốc toạ độ ở giữa phòng; x âm về bên trái, x dương về bên phải (nhìn lên bảng); y là độ cao (trần ≈ 3,2); z âm về phía bảng, z dương về cuối lớp.
            Góc quay (độ): 0 = hướng về bảng, 180 = hướng về cuối lớp.{draft.kind === 'rfid' ? ' Đầu đọc thẻ để x = 0, z = 0 sẽ tự đặt cạnh cửa ra vào.' : ''}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumberInput label="x" value={draft.position.x} onValueChange={(v) => setPos('x', v)} step={0.1} decimals={2} />
            <NumberInput label="y (độ cao)" value={draft.position.y} onValueChange={(v) => setPos('y', v)} step={0.1} decimals={2} min={0} max={3.2} />
            <NumberInput label="z" value={draft.position.z} onValueChange={(v) => setPos('z', v)} step={0.1} decimals={2} />
            <NumberInput label="Góc quay (°)" value={draft.position.ry} onValueChange={(v) => setPos('ry', v)} step={15} decimals={0} min={-360} max={360} />
          </div>
        </fieldset>
        <Switch checked={draft.isActive} onCheckedChange={(v) => set('isActive', v)} label="Đang hoạt động" description="Thiết bị tắt sẽ bị từ chối khi gửi dữ liệu (403)." />
        <Textarea label="Ghi chú" value={draft.note} onChange={(e) => set('note', e.target.value)} maxLength={1000} rows={2} />
        {error && (
          <Callout tone="danger" compact>
            {error}
          </Callout>
        )}
      </form>
    </Modal>
  );
}
