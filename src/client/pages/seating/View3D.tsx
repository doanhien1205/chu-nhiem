/** Chế độ 3D: lớp học Three.js + panel bên phải (chỗ đang chọn, thống kê nhanh, chưa xếp chỗ, thiết bị). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeftRight, Camera, ChevronsLeft, ChevronsRight, Cpu, Radio, UserMinus, UserPlus, UserRound } from 'lucide-react';
import type { ClassDevice, SeatingLayout, SeatingOverlayStudent, Student } from '../../../shared/types';
import { ATTENDANCE_KIND_LABEL, DEVICE_KIND_LABEL, STUDENT_ROLE_LABEL } from '../../../shared/labels';
import { Classroom3D, describeSeat, type CameraPreset, type Classroom3DDevice, type Occupant } from '../../components/classroom3d';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select, type SelectOption } from '../../components/ui/Select';
import { cn } from '../../lib/cn';
import { formatDate, formatNumber } from '../../lib/format';
import type { SeatActions } from './useSeatActions';

export interface View3DProps {
  layout: SeatingLayout;
  occupants: Record<string, Occupant>;
  overlay: ReadonlyMap<number, SeatingOverlayStudent>;
  students: ReadonlyMap<number, Student>;
  unseated: ReadonlyArray<Student>;
  devices: ReadonlyArray<ClassDevice>;
  preset: CameraPreset;
  showLabels: boolean;
  actions: SeatActions;
  onOpenDevice: (id: number) => void;
}

function SeatPanel({
  layout,
  seatId,
  overlay,
  students,
  unseated,
  actions,
}: Pick<View3DProps, 'layout' | 'overlay' | 'students' | 'unseated' | 'actions'> & { seatId: string }) {
  const seat = layout.seats.find((s) => s.id === seatId);
  const [target, setTarget] = useState<number | ''>('');
  if (!seat) return null;
  const st = seat.studentId !== null ? students.get(seat.studentId) : undefined;
  const ov = seat.studentId !== null ? overlay.get(seat.studentId) : undefined;
  const seatOfStudent = new Map(layout.seats.filter((s) => s.studentId !== null).map((s) => [s.studentId as number, s]));

  const swapOptions: ReadonlyArray<SelectOption<number>> = [...students.values()]
    .filter((s) => s.status === 'active' && s.id !== seat.studentId)
    .map((s) => {
      const where = seatOfStudent.get(s.id);
      return { value: s.id, label: `${s.fullName} – ${where ? describeSeat(where, layout.room) : 'chưa xếp chỗ'}` };
    });
  const assignOptions: ReadonlyArray<SelectOption<number>> = unseated.map((s) => ({ value: s.id, label: s.fullName }));

  const doSwap = async () => {
    if (target === '') return;
    const other = seatOfStudent.get(target);
    const ok = other ? await actions.swap(seat.id, other.id) : await actions.assign(seat.id, target);
    if (ok) setTarget('');
  };

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
          Chỗ {seat.id} · {describeSeat(seat, layout.room)}
        </p>
        {st ? (
          <>
            <p className="mt-1 text-base font-semibold text-fg">{st.fullName}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <Badge size="sm">{st.code}</Badge>
              {st.groupNo && <Badge size="sm" tone="info">Tổ {st.groupNo}</Badge>}
              {st.role && <Badge size="sm" tone="brand">{STUDENT_ROLE_LABEL[st.role]}</Badge>}
              {seat.locked && <Badge size="sm" tone="warning">Chỗ cố định</Badge>}
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-fg-muted">Chỗ trống{seat.locked ? ' (cố định)' : ''}</p>
        )}
      </div>
      {ov && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-fg-muted">Hôm nay</dt>
          <dd className={cn('font-medium', ov.absentToday ? 'text-orange-600' : 'text-success-700')}>
            {ov.absentToday ? `Vắng ${ATTENDANCE_KIND_LABEL[ov.absentToday].toLowerCase()}` : 'Có mặt'}
          </dd>
          <dt className="text-fg-muted">Check-in</dt>
          <dd>{ov.checkedInAt ? formatDate(ov.checkedInAt, 'HH:mm') : '—'}</dd>
          <dt className="text-fg-muted">Cảnh báo</dt>
          <dd>
            {ov.alerts.danger + ov.alerts.warning + ov.alerts.info === 0 ? (
              '—'
            ) : (
              <span className="flex flex-wrap gap-1">
                {ov.alerts.danger > 0 && <Badge size="sm" tone="danger">{ov.alerts.danger} nguy cơ</Badge>}
                {ov.alerts.warning > 0 && <Badge size="sm" tone="warning">{ov.alerts.warning} cảnh báo</Badge>}
                {ov.alerts.info > 0 && <Badge size="sm" tone="info">{ov.alerts.info} lưu ý</Badge>}
              </span>
            )}
          </dd>
          <dt className="text-fg-muted">Vi phạm tuần</dt>
          <dd>{ov.violationsThisWeek}</dd>
          <dt className="text-fg-muted">ĐTB kì</dt>
          <dd className="tabular">{ov.averageScore !== null ? formatNumber(ov.averageScore) : '—'}</dd>
          {ov.birthdayToday && (
            <dd className="col-span-2 text-pink-600">🎂 Sinh nhật hôm nay</dd>
          )}
        </dl>
      )}
      {st && (
        <div className="flex flex-wrap gap-2">
          <Link to={`/hoc-sinh/${st.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-[13px] font-medium text-fg hover:bg-surface-muted hover:no-underline">
            <UserRound className="size-4" aria-hidden="true" /> Hồ sơ
          </Link>
          <Button size="sm" variant="ghost" leftIcon={<UserMinus />} onClick={() => void actions.assign(seat.id, null)} disabled={actions.pending}>
            Bỏ khỏi chỗ
          </Button>
        </div>
      )}
      {st ? (
        <div className="flex items-end gap-2">
          <Select<number>
            label="Đổi chỗ với…"
            size="sm"
            options={swapOptions}
            value={target}
            onValueChange={setTarget}
            placeholder="Chọn học sinh"
            containerClassName="min-w-0 flex-1"
          />
          <Button size="sm" leftIcon={<ArrowLeftRight />} onClick={() => void doSwap()} disabled={target === '' || actions.pending}>
            Đổi
          </Button>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          <Select<number>
            label="Xếp học sinh vào chỗ này"
            size="sm"
            options={assignOptions}
            value={target}
            onValueChange={setTarget}
            placeholder={assignOptions.length ? 'Chọn học sinh chưa có chỗ' : 'Mọi học sinh đã có chỗ'}
            containerClassName="min-w-0 flex-1"
          />
          <Button
            size="sm"
            leftIcon={<UserPlus />}
            onClick={() => target !== '' && void actions.assign(seat.id, target).then((ok) => ok && setTarget(''))}
            disabled={target === '' || actions.pending}
          >
            Xếp
          </Button>
        </div>
      )}
    </div>
  );
}

const DEVICE_ICON = { camera: <Camera />, sensor: <Cpu />, rfid: <Radio />, other: <Cpu /> } as const;

export function View3D({ layout, occupants, overlay, students, unseated, devices, preset, showLabels, actions, onOpenDevice }: View3DProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const devices3d: Classroom3DDevice[] = useMemo(
    () => devices.map((d) => ({ id: d.id, name: d.name, kind: d.kind, position: d.position, active: d.isActive })),
    [devices],
  );
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let checked = 0;
    for (const s of overlay.values()) {
      if (s.absentToday) absent++;
      else present++;
      if (s.checkedInAt) checked++;
    }
    return { present, absent, checked };
  }, [overlay]);
  const height = typeof window !== 'undefined' ? Math.max(420, Math.round(window.innerHeight * 0.7)) : 560;

  return (
    <div className={cn('grid gap-4', panelOpen && 'xl:grid-cols-[minmax(0,1fr)_340px]')}>
      <div className="relative min-w-0">
        <Classroom3D
          room={layout.room}
          seats={layout.seats}
          occupants={occupants}
          mode="teacher"
          selectedSeatId={selected}
          onSelectSeat={setSelected}
          devices={devices3d}
          onSelectDevice={onOpenDevice}
          showLabels={showLabels}
          cameraPreset={preset}
          height={height}
        />
        <Button
          size="xs"
          variant="secondary"
          className="absolute top-2 left-2"
          leftIcon={panelOpen ? <ChevronsRight /> : <ChevronsLeft />}
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
        >
          {panelOpen ? 'Ẩn bảng thông tin' : 'Hiện bảng thông tin'}
        </Button>
      </div>
      {panelOpen && (
        <aside className="space-y-4" aria-label="Thông tin sơ đồ">
          <Card padding="sm">
            {selected ? (
              <SeatPanel key={selected} layout={layout} seatId={selected} overlay={overlay} students={students} unseated={unseated} actions={actions} />
            ) : (
              <p className="text-sm text-fg-muted">Bấm vào một chỗ ngồi trong lớp học để xem thông tin và đổi chỗ.</p>
            )}
          </Card>
          <Card padding="sm">
            <p className="mb-2 text-sm font-semibold">Hôm nay</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md bg-success-50 py-2 dark:bg-success-800/20">
                <p className="text-lg font-semibold text-success-700 tabular">{stats.present}</p>
                <p className="text-[11px] text-fg-muted">Có mặt</p>
              </div>
              <div className="rounded-md bg-orange-50 py-2 dark:bg-orange-900/20">
                <p className="text-lg font-semibold text-orange-600 tabular">{stats.absent}</p>
                <p className="text-[11px] text-fg-muted">Vắng</p>
              </div>
              <div className="rounded-md bg-brand-50 py-2 dark:bg-brand-950">
                <p className="text-lg font-semibold text-brand-700 tabular">{stats.checked}</p>
                <p className="text-[11px] text-fg-muted">Đã check-in</p>
              </div>
            </div>
          </Card>
          <Card padding="sm">
            <p className="mb-2 text-sm font-semibold">Chưa xếp chỗ ({unseated.length})</p>
            {unseated.length === 0 ? (
              <p className="text-sm text-fg-muted">Mọi học sinh đang học đều đã có chỗ.</p>
            ) : (
              <ul className="flex max-h-40 flex-wrap gap-1 overflow-y-auto scrollbar-thin">
                {unseated.map((s) => (
                  <li key={s.id}>
                    <Badge size="sm">{s.fullName}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card padding="sm">
            <p className="mb-2 text-sm font-semibold">Thiết bị trong lớp ({devices.length})</p>
            {devices.length === 0 ? (
              <p className="text-sm text-fg-muted">Chưa có thiết bị. Thêm ở thẻ "Thiết bị & IoT".</p>
            ) : (
              <ul className="space-y-1">
                {devices.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDevice(d.id)}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-muted [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-fg-muted"
                    >
                      {DEVICE_ICON[d.kind]}
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      <span className="text-[11px] text-fg-muted">{DEVICE_KIND_LABEL[d.kind]}</span>
                      <span className={cn('size-2 rounded-full', d.isActive ? 'bg-success-500' : 'bg-fg-subtle')} title={d.isActive ? 'Đang hoạt động' : 'Đang tắt'} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      )}
    </div>
  );
}
