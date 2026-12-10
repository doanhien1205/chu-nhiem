/**
 * Sơ đồ lớp (/so-do-lop) – docs/DESIGN.md mục 9.1, 9.6: chọn/tạo/nhân bản/xoá sơ đồ, chế độ 3D (Three.js) ↔ 2D kéo-thả,
 * tự xếp chỗ, phủ điểm danh – cảnh báo – check-in – sinh nhật, thiết bị IoT/camera và check-in hôm nay, in sơ đồ.
 */
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Armchair, Box, CheckCircle2, Copy, Eye, LayoutGrid, LogIn, Pencil, Plus, Settings2, Star, Trash2, Webcam } from 'lucide-react';
import type { SeatingLayout, SeatingOverlayStudent, Student } from '../../shared/types';
import { useActivateSeatingLayout, useCurrentClass, useDeleteSeatingLayout, useDevices, useDuplicateSeatingLayout, useSeatingLayouts, useSeatingOverlay, useStudents } from '../api/hooks';
import { errorMessage } from '../api/http';
import type { CameraPreset } from '../components/classroom3d';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorState } from '../components/ui/Callout';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Select, type SelectOption } from '../components/ui/Select';
import { Skeleton } from '../components/ui/Skeleton';
import { Switch } from '../components/ui/Switch';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { useToast } from '../components/ui/Toast';
import { useLocalStorage } from '../lib/useLocalStorage';
import { Arrange2D } from './seating/Arrange2D';
import { CheckinsTab } from './seating/CheckinsTab';
import { DEFAULT_TOGGLES, TOGGLE_LABEL, buildOccupants, defaultRoom, type OverlayToggles } from './seating/common';
import { DeviceViewModal } from './seating/DeviceViewModal';
import { DevicesTab } from './seating/DevicesTab';
import { DropdownMenu } from './seating/DropdownMenu';
import { LayoutFormModal } from './seating/LayoutFormModal';
import { PrintSheet } from './seating/PrintSheet';
import { useSeatActions } from './seating/useSeatActions';
import { View3D } from './seating/View3D';

type TabKey = 'so-do' | 'thiet-bi' | 'check-in';
const TABS: ReadonlyArray<TabItem<TabKey>> = [
  { value: 'so-do', label: 'Sơ đồ chỗ ngồi', icon: <Armchair /> },
  { value: 'thiet-bi', label: 'Thiết bị & IoT', icon: <Webcam /> },
  { value: 'check-in', label: 'Check-in hôm nay', icon: <LogIn /> },
];
const ID_PREFIX = 'so-do-lop';
const isTab = (v: string | null): v is TabKey => TABS.some((t) => t.value === v);

const PRESET_OPTIONS: ReadonlyArray<SelectOption<CameraPreset>> = [
  { value: 'orbit', label: 'Góc chéo' },
  { value: 'top', label: 'Nhìn từ trên' },
  { value: 'teacher', label: 'Từ bàn giáo viên' },
  { value: 'back', label: 'Từ cuối lớp' },
];

export function SeatingPage() {
  const { classId, classInfo, today } = useCurrentClass();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: TabKey = isTab(rawTab) ? rawTab : 'so-do';
  const setTab = (next: TabKey) =>
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        sp.set('tab', next);
        return sp;
      },
      { replace: true },
    );

  const layoutsQ = useSeatingLayouts(classId);
  const overlayQ = useSeatingOverlay(classId, today);
  const studentsQ = useStudents(classId);
  const devicesQ = useDevices(classId);
  const activate = useActivateSeatingLayout(classId);
  const duplicate = useDuplicateSeatingLayout(classId);
  const remove = useDeleteSeatingLayout(classId);

  const [pickedId, setPickedId] = useState<number | null>(null);
  const [mode, setMode] = useLocalStorage<'3d' | '2d'>('so-do-lop.mode', '3d');
  const [preset, setPreset] = useLocalStorage<CameraPreset>('so-do-lop.camera', 'orbit');
  const [toggles, setToggles] = useLocalStorage<OverlayToggles>('so-do-lop.toggles', DEFAULT_TOGGLES);
  const [formOpen, setFormOpen] = useState<'create' | 'edit' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewDeviceId, setViewDeviceId] = useState<number | null>(null);
  const t: OverlayToggles = { ...DEFAULT_TOGGLES, ...toggles };

  const layouts = useMemo(() => layoutsQ.data ?? [], [layoutsQ.data]);
  const layout: SeatingLayout | undefined = layouts.find((l) => l.id === pickedId) ?? layouts.find((l) => l.isActive) ?? layouts[0];

  const overlay = useMemo(() => new Map<number, SeatingOverlayStudent>((overlayQ.data?.students ?? []).map((s) => [s.studentId, s])), [overlayQ.data]);
  const students = useMemo(() => new Map<number, Student>((studentsQ.data ?? []).map((s) => [s.id, s])), [studentsQ.data]);
  const activeStudents = useMemo(() => (studentsQ.data ?? []).filter((s) => s.status === 'active'), [studentsQ.data]);
  const nameOf = useCallback((id: number) => students.get(id)?.fullName ?? overlay.get(id)?.name ?? `học sinh #${id}`, [students, overlay]);
  const occupants = useMemo(() => (layout ? buildOccupants(layout.seats, overlay, t, nameOf) : {}), [layout, overlay, nameOf, t.labels, t.attendance, t.alerts, t.checkins, t.birthdays]);
  const unseated = useMemo(() => {
    const seated = new Set((layout?.seats ?? []).map((s) => s.studentId).filter((v): v is number => v !== null));
    return activeStudents.filter((s) => !seated.has(s.id));
  }, [layout, activeStudents]);
  const studentCount = overlayQ.data?.students.length ?? activeStudents.length;
  const actions = useSeatActions(classId, layout, nameOf);
  const devices = devicesQ.data ?? [];
  const viewDevice = devices.find((d) => d.id === viewDeviceId) ?? null;

  const run = async (p: Promise<unknown>, ok: string) => {
    try {
      await p;
      toast.success(ok);
    } catch (e) {
      toast.error('Thao tác thất bại', { description: errorMessage(e) });
    }
  };

  const layoutOptions: ReadonlyArray<SelectOption<number>> = layouts.map((l) => ({ value: l.id, label: `${l.isActive ? '★ ' : ''}${l.name}${l.isActive ? ' (đang dùng)' : ''}` }));

  const toolbar = layout && (
    <Card padding="sm" className="space-y-3" data-print-hide>
      <div className="flex flex-wrap items-end gap-2">
        <Select<number>
          label="Sơ đồ"
          size="sm"
          options={layoutOptions}
          value={layout.id}
          onValueChange={(v) => v !== '' && setPickedId(v)}
          containerClassName="min-w-56"
        />
        {layout.isActive ? (
          <Badge tone="success" icon={<CheckCircle2 />} className="mb-1.5">
            Đang dùng
          </Badge>
        ) : (
          <Badge tone="neutral" className="mb-1.5">
            Không dùng
          </Badge>
        )}
        <Button size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => setFormOpen('create')}>
          Tạo sơ đồ
        </Button>
        <DropdownMenu
          label="Sơ đồ này"
          icon={<Settings2 />}
          items={[
            {
              key: 'activate',
              label: 'Đặt làm sơ đồ đang dùng',
              icon: <Star />,
              disabled: layout.isActive,
              onSelect: () => void run(activate.mutateAsync(layout.id), `Đang dùng sơ đồ "${layout.name}"`),
            },
            {
              key: 'dup',
              label: 'Nhân bản',
              icon: <Copy />,
              onSelect: () =>
                void duplicate
                  .mutateAsync(layout.id)
                  .then((d) => {
                    setPickedId(d.id);
                    toast.success(`Đã tạo "${d.name}"`);
                  })
                  .catch((e: unknown) => toast.error('Không nhân bản được', { description: errorMessage(e) })),
            },
            { key: 'edit', label: 'Đổi tên / cấu hình phòng', icon: <Pencil />, onSelect: () => setFormOpen('edit') },
            { key: 'del', label: 'Xoá sơ đồ', icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(true) },
          ]}
        />
        <div className="ml-auto flex flex-wrap items-end gap-2">
          <Tabs<'3d' | '2d'>
            variant="segmented"
            size="sm"
            items={[
              { value: '3d', label: '3D', icon: <Box /> },
              { value: '2d', label: '2D sắp xếp', icon: <LayoutGrid /> },
            ]}
            value={mode}
            onChange={setMode}
            aria-label="Chế độ xem"
          />
          {mode === '3d' && (
            <Select<CameraPreset> size="sm" aria-label="Góc nhìn" options={PRESET_OPTIONS} value={preset} onValueChange={(v) => v && setPreset(v)} />
          )}
          <DropdownMenu label="Hiển thị" icon={<Eye />} align="right" width="w-64">
            <div className="space-y-2 p-2">
              {(Object.keys(TOGGLE_LABEL) as Array<keyof OverlayToggles>).map((k) => (
                <Switch key={k} size="sm" checked={t[k]} onCheckedChange={(v) => setToggles({ ...t, [k]: v })} label={TOGGLE_LABEL[k]} />
              ))}
            </div>
          </DropdownMenu>
        </div>
      </div>
    </Card>
  );

  let content: React.ReactNode;
  if (layoutsQ.isError) content = <ErrorState error={layoutsQ.error} onRetry={() => void layoutsQ.refetch()} />;
  else if (layoutsQ.isPending) content = <Skeleton className="h-[60vh] w-full rounded-xl" />;
  else if (!layout)
    content = (
      <Card flush>
        <EmptyState
          size="lg"
          icon={<Armchair />}
          title="Chưa có sơ đồ chỗ ngồi"
          description={`Tạo sơ đồ để xem lớp học 3D, kéo-thả xếp chỗ và theo dõi điểm danh, cảnh báo, check-in. Gợi ý: ${defaultRoom(studentCount).rows} hàng × 4 cột bàn đôi cho ${studentCount} học sinh.`}
          action={
            <Button leftIcon={<Plus />} onClick={() => setFormOpen('create')}>
              Tạo sơ đồ
            </Button>
          }
        />
      </Card>
    );
  else
    content = (
      <div className="space-y-4">
        {toolbar}
        {overlayQ.isError && <ErrorState compact error={overlayQ.error} title="Không tải được trạng thái hôm nay" onRetry={() => void overlayQ.refetch()} />}
        <div data-print-hide>
          {mode === '3d' ? (
            <View3D
              layout={layout}
              occupants={occupants}
              overlay={overlay}
              students={students}
              unseated={unseated}
              devices={devices}
              preset={preset}
              showLabels={t.labels}
              actions={actions}
              onOpenDevice={setViewDeviceId}
            />
          ) : (
            <Arrange2D
              classId={classId}
              layout={layout}
              occupants={occupants}
              overlay={overlay}
              students={students}
              unseated={unseated}
              showLabels={t.labels}
              showGroups={t.groups}
              actions={actions}
              onPrint={() => window.print()}
            />
          )}
        </div>
        <PrintSheet className={classInfo.name} schoolYear={classInfo.schoolYear} layout={layout} occupants={occupants} unseated={unseated} today={today} />
      </div>
    );

  return (
    <>
      <div data-print-hide>
        <PageHeader
          title="Sơ đồ lớp"
          description="Lớp học 3D/2D: xếp chỗ, phủ điểm danh – cảnh báo – check-in, thiết bị trong lớp."
        >
          <Tabs items={TABS} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục sơ đồ lớp" />
        </PageHeader>
      </div>
      <TabPanel idPrefix={ID_PREFIX} value="so-do" active={tab === 'so-do'}>
        {content}
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="thiet-bi" active={tab === 'thiet-bi'}>
        <div data-print-hide>
          <DevicesTab classId={classId} onView={setViewDeviceId} />
        </div>
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="check-in" active={tab === 'check-in'}>
        <div data-print-hide>
          <CheckinsTab classId={classId} today={today} students={activeStudents} devices={devices} />
        </div>
      </TabPanel>

      <LayoutFormModal
        open={formOpen !== null}
        onClose={() => setFormOpen(null)}
        classId={classId}
        layout={formOpen === 'edit' ? layout : null}
        initialRoom={defaultRoom(studentCount)}
        studentCount={studentCount}
        onSaved={(l) => setPickedId(l.id)}
      />
      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title={`Xoá sơ đồ "${layout?.name ?? ''}"?`}
        description={layout?.isActive ? 'Đây là sơ đồ đang dùng; sơ đồ cập nhật gần nhất còn lại sẽ trở thành đang dùng.' : 'Thao tác không thể hoàn tác.'}
        confirmLabel="Xoá sơ đồ"
        loading={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (!layout) return;
          try {
            await remove.mutateAsync(layout.id);
            toast.success(`Đã xoá sơ đồ "${layout.name}"`);
            setPickedId(null);
            setConfirmDelete(false);
          } catch (e) {
            toast.error('Không xoá được', { description: errorMessage(e) });
          }
        }}
      />
      <DeviceViewModal device={viewDevice} onClose={() => setViewDeviceId(null)} />
    </>
  );
}
