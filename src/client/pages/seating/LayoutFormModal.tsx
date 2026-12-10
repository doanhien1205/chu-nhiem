/** Modal tạo sơ đồ mới / đổi tên & cấu hình phòng của sơ đồ (PUT room → máy chủ sinh lại lưới). */
import { useEffect, useState, type FormEvent } from 'react';
import type { DeskType, DoorPosition, SeatingLayout, SeatingRoom, TeacherDeskPosition, WindowsSide } from '../../../shared/types';
import { DESK_TYPE_LABEL } from '../../../shared/labels';
import { useCreateSeatingLayout, useSaveSeatingLayout } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Checkbox } from '../../components/ui/Checkbox';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { NumberInput } from '../../components/ui/NumberInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { useToast } from '../../components/ui/Toast';
import { DOOR_LABEL, TEACHER_DESK_LABEL, WINDOWS_LABEL } from './common';

const opts = <V extends string>(rec: Record<V, string>): ReadonlyArray<SelectOption<V>> =>
  (Object.keys(rec) as V[]).map((value) => ({ value, label: rec[value] }));
const DESK_OPTIONS = opts<DeskType>(DESK_TYPE_LABEL);
const TEACHER_OPTIONS = opts<TeacherDeskPosition>(TEACHER_DESK_LABEL);
const DOOR_OPTIONS = opts<DoorPosition>(DOOR_LABEL);
const WINDOW_OPTIONS = opts<WindowsSide>(WINDOWS_LABEL);
const FORM_ID = 'seating-layout-form';

const sameRoom = (a: SeatingRoom, b: SeatingRoom): boolean =>
  a.rows === b.rows &&
  a.cols === b.cols &&
  a.deskType === b.deskType &&
  a.teacherDesk === b.teacherDesk &&
  a.door === b.door &&
  a.windowsSide === b.windowsSide &&
  [...a.aisles].sort().join(',') === [...b.aisles].sort().join(',');

export interface LayoutFormModalProps {
  open: boolean;
  onClose: () => void;
  classId: number;
  /** có → sửa sơ đồ này */
  layout?: SeatingLayout | null;
  initialRoom: SeatingRoom;
  studentCount: number;
  onSaved?: (layout: SeatingLayout) => void;
}

export function LayoutFormModal({ open, onClose, classId, layout, initialRoom, studentCount, onSaved }: LayoutFormModalProps) {
  const isEdit = Boolean(layout);
  const create = useCreateSeatingLayout(classId);
  const save = useSaveSeatingLayout(classId);
  const toast = useToast();
  const [name, setName] = useState('');
  const [room, setRoom] = useState<SeatingRoom>(initialRoom);
  const [activate, setActivate] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(layout?.name ?? 'Sơ đồ lớp');
    setRoom(layout?.room ?? initialRoom);
    setActivate(true);
    setError(null);
  }, [open, layout?.id]);

  const pending = create.isPending || save.isPending;
  const set = <K extends keyof SeatingRoom>(k: K, v: SeatingRoom[K]) => setRoom((r) => ({ ...r, [k]: v }));
  const capacity = room.rows * room.cols * (room.deskType === 'double' ? 2 : 1);
  const seatedCount = layout ? layout.seats.filter((s) => s.studentId !== null).length : 0;
  const roomChanged = layout ? !sameRoom(layout.room, room) : false;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanRoom: SeatingRoom = { ...room, aisles: room.aisles.filter((a) => a < room.cols - 1).sort((a, b) => a - b) };
    try {
      const saved = layout
        ? await save.mutateAsync({ id: layout.id, body: { name: name.trim(), ...(roomChanged ? { room: cleanRoom } : {}) } })
        : await create.mutateAsync({ name: name.trim() || 'Sơ đồ lớp', room: cleanRoom, activate });
      toast.success(isEdit ? `Đã lưu sơ đồ "${saved.name}"` : `Đã tạo sơ đồ "${saved.name}"`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !pending && onClose()}
      size="lg"
      title={isEdit ? 'Đổi tên & cấu hình phòng' : 'Tạo sơ đồ chỗ ngồi'}
      description={isEdit ? 'Đổi số hàng/cột hoặc loại bàn sẽ sinh lại lưới chỗ; học sinh ở chỗ còn tồn tại được giữ nguyên.' : 'Mô tả phòng học để dựng sơ đồ 3D/2D.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" form={FORM_ID} loading={pending}>
            {isEdit ? 'Lưu' : 'Tạo sơ đồ'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit} className="space-y-4">
        <Input label="Tên sơ đồ" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required data-autofocus />
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberInput label="Số hàng bàn" value={room.rows} onValueChange={(v) => set('rows', Math.min(12, Math.max(1, v ?? 1)))} min={1} max={12} step={1} decimals={0} />
          <NumberInput label="Số cột bàn" value={room.cols} onValueChange={(v) => set('cols', Math.min(12, Math.max(1, v ?? 1)))} min={1} max={12} step={1} decimals={0} />
          <Select label="Loại bàn" options={DESK_OPTIONS} value={room.deskType} onValueChange={(v) => v && set('deskType', v)} />
        </div>
        <p className={capacity < studentCount ? 'text-sm text-danger-600' : 'text-sm text-fg-muted'}>
          Sức chứa: <strong>{capacity}</strong> chỗ cho {studentCount} học sinh đang học{capacity < studentCount ? ' – không đủ chỗ!' : '.'}
        </p>
        {room.cols > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-fg">Lối đi (sau cột bàn)</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {Array.from({ length: room.cols - 1 }, (_, c) => (
                <Checkbox
                  key={c}
                  label={`Sau cột ${c + 1}`}
                  checked={room.aisles.includes(c)}
                  onCheckedChange={(on) => set('aisles', on ? [...room.aisles, c] : room.aisles.filter((a) => a !== c))}
                />
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label="Bàn giáo viên" options={TEACHER_OPTIONS} value={room.teacherDesk} onValueChange={(v) => v && set('teacherDesk', v)} />
          <Select label="Cửa ra vào" options={DOOR_OPTIONS} value={room.door} onValueChange={(v) => v && set('door', v)} />
          <Select label="Cửa sổ" options={WINDOW_OPTIONS} value={room.windowsSide} onValueChange={(v) => v && set('windowsSide', v)} />
        </div>
        <p className="text-xs text-fg-muted">Trái/phải tính khi đứng cuối lớp nhìn lên bảng. Hàng 1 là hàng gần bảng nhất.</p>
        {!isEdit && <Switch checked={activate} onCheckedChange={setActivate} label="Đặt làm sơ đồ đang dùng" />}
        {isEdit && roomChanged && seatedCount > 0 && (
          <Callout tone="warning" compact>
            Cấu hình phòng thay đổi: lưới chỗ sẽ được sinh lại, học sinh ở chỗ không còn tồn tại sẽ chuyển về "Chưa xếp chỗ".
          </Callout>
        )}
        {error && (
          <Callout tone="danger" compact>
            {error}
          </Callout>
        )}
      </form>
    </Modal>
  );
}
