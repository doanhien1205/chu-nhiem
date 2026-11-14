/**
 * Chế độ 2D sắp xếp (dnd-kit): mỗi chỗ là vùng thả, học sinh là phần tử kéo (từ "Chưa xếp chỗ" hoặc từ chỗ đang ngồi).
 * Thả vào chỗ trống → gán; thả vào chỗ có người → đổi chỗ; thả về "Chưa xếp chỗ" → bỏ khỏi chỗ. Khoá chỗ bằng biểu tượng ổ khoá.
 */
import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Eraser, GripVertical, Lock, LockOpen, Printer, Shuffle } from 'lucide-react';
import type { AutoArrangeStrategy, Seat, SeatingLayout, SeatingOverlayStudent, Student } from '../../../shared/types';
import { useAutoArrange } from '../../api/hooks';
import { errorMessage, isApiClientError } from '../../api/http';
import { Classroom2D, SeatBadges, isAbsent, occupantShortLabel, occupantTooltip, seatStateClass, type Occupant } from '../../components/classroom3d';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { AUTO_ARRANGE_OPTIONS, groupDot } from './common';
import { DropdownMenu } from './DropdownMenu';
import type { SeatActions } from './useSeatActions';

interface DragData {
  studentId: number;
  fromSeat: string | null;
}

const POOL_ID = 'pool';

function DraggableStudent({
  studentId,
  fromSeat,
  children,
  className,
  title,
}: {
  studentId: number;
  fromSeat: string | null;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const data: DragData = { studentId, fromSeat };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `student-${studentId}`, data });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      title={title}
      className={cn('cursor-grab touch-none select-none active:cursor-grabbing', isDragging && 'opacity-40', className)}
    >
      {children}
    </div>
  );
}

function DroppableSeat({
  seat,
  occupant,
  group,
  showGroups,
  showLabels,
  onToggleLock,
}: {
  seat: Seat;
  occupant: Occupant | undefined;
  group: number | null;
  showGroups: boolean;
  showLabels: boolean;
  onToggleLock: (seat: Seat) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `seat-${seat.id}`, data: { seatId: seat.id } });
  const lockBtn = (
    <button
      type="button"
      onClick={() => onToggleLock(seat)}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        'absolute top-0.5 left-0.5 z-10 inline-flex size-4 items-center justify-center rounded text-fg-subtle hover:bg-surface-muted hover:text-fg',
        seat.locked && 'text-warning-600',
      )}
      title={seat.locked ? 'Đang cố định – bấm để bỏ khoá' : 'Cố định chỗ (không bị tự xếp lại)'}
      aria-label={seat.locked ? `Bỏ khoá chỗ ${seat.id}` : `Khoá chỗ ${seat.id}`}
      aria-pressed={Boolean(seat.locked)}
    >
      {seat.locked ? <Lock className="size-3" /> : <LockOpen className="size-3 opacity-50" />}
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      className={cn(seatStateClass(occupant, false), 'h-14', isOver && 'border-brand-500 bg-brand-50 ring-2 ring-brand-400 dark:bg-brand-950')}
    >
      {lockBtn}
      {showGroups && group !== null && (
        <span className={cn('absolute inset-x-1.5 bottom-0.5 h-1 rounded-full', groupDot(group))} title={`Tổ ${group}`} aria-hidden="true" />
      )}
      {occupant && seat.studentId !== null ? (
        <DraggableStudent studentId={seat.studentId} fromSeat={seat.id} className="flex h-full w-full items-center justify-center px-1 pl-4" title={occupantTooltip(occupant, 'teacher')}>
          <span className={cn('block truncate text-[12px] leading-tight', isAbsent(occupant) && 'line-through')}>{showLabels ? occupant.label : occupantShortLabel(occupant)}</span>
        </DraggableStudent>
      ) : (
        <span className="text-[11px] text-fg-subtle">Trống</span>
      )}
      <SeatBadges occupant={occupant} />
    </div>
  );
}

function Pool({ students, overlay, showGroups }: { students: ReadonlyArray<Student>; overlay: ReadonlyMap<number, SeatingOverlayStudent>; showGroups: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: POOL_ID });
  return (
    <Card padding="sm" className={cn('transition-colors', isOver && 'ring-2 ring-brand-400')}>
      <div ref={setNodeRef} className="min-h-24">
        <p className="mb-1 text-sm font-semibold">Chưa xếp chỗ ({students.length})</p>
        <p className="mb-2 text-xs text-fg-muted">Kéo học sinh vào chỗ trên sơ đồ; kéo về đây để bỏ khỏi chỗ.</p>
        <ul className="flex flex-col gap-1">
          {students.map((s) => {
            const ov = overlay.get(s.id);
            return (
              <li key={s.id}>
                <DraggableStudent
                  studentId={s.id}
                  fromSeat={null}
                  className="flex items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1.5 text-sm hover:border-brand-400"
                >
                  <GripVertical className="size-3.5 shrink-0 text-fg-subtle" aria-hidden="true" />
                  {showGroups && s.groupNo && <span className={cn('size-2 shrink-0 rounded-full', groupDot(s.groupNo))} />}
                  <span className="min-w-0 flex-1 truncate">{s.fullName}</span>
                  {ov?.absentToday && <span className="text-[11px] text-orange-600">vắng</span>}
                </DraggableStudent>
              </li>
            );
          })}
          {students.length === 0 && <li className="text-sm text-fg-muted">Mọi học sinh đang học đều đã có chỗ.</li>}
        </ul>
      </div>
    </Card>
  );
}

export interface Arrange2DProps {
  classId: number;
  layout: SeatingLayout;
  occupants: Record<string, Occupant>;
  overlay: ReadonlyMap<number, SeatingOverlayStudent>;
  students: ReadonlyMap<number, Student>;
  unseated: ReadonlyArray<Student>;
  showLabels: boolean;
  showGroups: boolean;
  actions: SeatActions;
  onPrint: () => void;
}

export function Arrange2D({ classId, layout, occupants, overlay, students, unseated, showLabels, showGroups, actions, onPrint }: Arrange2DProps) {
  const toast = useToast();
  const auto = useAutoArrange(classId);
  const [active, setActive] = useState<DragData | null>(null);
  const [pendingStrategy, setPendingStrategy] = useState<AutoArrangeStrategy | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  const nameOf = (id: number) => students.get(id)?.fullName ?? overlay.get(id)?.name ?? `#${id}`;

  const onDragStart = (e: DragStartEvent) => setActive((e.active.data.current as DragData | undefined) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    const data = e.active.data.current as DragData | undefined;
    if (!data || !e.over) return;
    const overId = String(e.over.id);
    if (overId === POOL_ID) {
      if (data.fromSeat) void actions.assign(data.fromSeat, null);
      return;
    }
    const target = overId.replace(/^seat-/, '');
    if (target === data.fromSeat) return;
    const targetSeat = layout.seats.find((s) => s.id === target);
    if (!targetSeat) return;
    if (data.fromSeat && targetSeat.studentId !== null) void actions.swap(data.fromSeat, target);
    else void actions.assign(target, data.studentId);
  };

  const toggleLock = (seat: Seat) => {
    const seats = layout.seats.map((s) => (s.id === seat.id ? { ...s, locked: !s.locked } : s));
    void actions.saveSeats(seats, seat.locked ? `Đã bỏ cố định chỗ ${seat.id}` : `Đã cố định chỗ ${seat.id}`);
  };

  const runAuto = async () => {
    if (!pendingStrategy) return;
    const label = AUTO_ARRANGE_OPTIONS.find((o) => o.value === pendingStrategy)?.label ?? '';
    try {
      await auto.mutateAsync({ id: layout.id, body: { strategy: pendingStrategy, seed: Math.floor(Math.random() * 1_000_000) } });
      toast.success(`Đã tự xếp chỗ: ${label.toLowerCase()}`);
    } catch (e) {
      if (isApiClientError(e) && e.code === 'not_enough_seats') toast.error('Không đủ chỗ ngồi', { description: 'Hãy tăng số hàng/cột của phòng trước khi tự xếp.' });
      else toast.error('Không tự xếp được', { description: errorMessage(e) });
    } finally {
      setPendingStrategy(null);
    }
  };

  const clearAll = async () => {
    const seats = layout.seats.map((s) => (s.locked ? s : { ...s, studentId: null }));
    const ok = await actions.saveSeats(seats, 'Đã xoá hết chỗ (giữ chỗ cố định)');
    if (ok) setConfirmClear(false);
  };

  const activeName = active ? nameOf(active.studentId) : '';
  const lockedCount = layout.seats.filter((s) => s.locked).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu
          label="Tự xếp"
          icon={<Shuffle />}
          variant="primary"
          loading={auto.isPending}
          width="w-80"
          items={AUTO_ARRANGE_OPTIONS.map((o) => ({ key: o.value, label: o.label, description: o.description, onSelect: () => setPendingStrategy(o.value) }))}
        />
        <Button size="sm" variant="secondary" leftIcon={<Eraser />} onClick={() => setConfirmClear(true)}>
          Xoá hết chỗ
        </Button>
        <Button size="sm" variant="secondary" leftIcon={<Printer />} onClick={onPrint}>
          In sơ đồ
        </Button>
        <span className="text-xs text-fg-muted">
          Kéo-thả để xếp/đổi chỗ · <Lock className="inline size-3" aria-hidden="true" /> cố định {lockedCount} chỗ
        </span>
      </div>
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
          <Classroom2D
            room={layout.room}
            seats={layout.seats}
            occupants={occupants}
            mode="teacher"
            editable
            showLabels={showLabels}
            renderSeat={(seat, st) => (
              <DroppableSeat
                seat={seat}
                occupant={st.occupant}
                group={seat.studentId !== null ? (students.get(seat.studentId)?.groupNo ?? null) : null}
                showGroups={showGroups}
                showLabels={showLabels}
                onToggleLock={toggleLock}
              />
            )}
          />
          <Pool students={unseated} overlay={overlay} showGroups={showGroups} />
        </div>
        <DragOverlay dropAnimation={null}>
          {active ? (
            <div className="rounded-md border border-brand-500 bg-surface px-3 py-1.5 text-sm font-medium shadow-lg">{activeName}</div>
          ) : null}
        </DragOverlay>
      </DndContext>
      {showGroups && (
        <div className="flex flex-wrap gap-3 text-xs text-fg-muted">
          {[...new Set([...students.values()].map((s) => s.groupNo).filter((g): g is number => g !== null))]
            .sort((a, b) => a - b)
            .map((g) => (
              <span key={g} className="inline-flex items-center gap-1">
                <span className={cn('size-2.5 rounded-full', groupDot(g))} /> Tổ {g}
              </span>
            ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingStrategy !== null}
        title={`Tự xếp chỗ: ${AUTO_ARRANGE_OPTIONS.find((o) => o.value === pendingStrategy)?.label ?? ''}`}
        description={
          pendingStrategy === 'random'
            ? 'Toàn bộ chỗ ngồi sẽ được xáo trộn lại.'
            : 'Chỗ ngồi hiện tại sẽ được sắp xếp lại; các chỗ đã cố định (ổ khoá) được giữ nguyên.'
        }
        confirmLabel="Tự xếp"
        loading={auto.isPending}
        onConfirm={runAuto}
        onCancel={() => setPendingStrategy(null)}
      />
      <ConfirmDialog
        open={confirmClear}
        tone="danger"
        title="Xoá hết chỗ ngồi?"
        description={`Mọi học sinh sẽ chuyển về "Chưa xếp chỗ", trừ ${lockedCount} chỗ đã cố định.`}
        confirmLabel="Xoá hết"
        loading={actions.pending}
        onConfirm={clearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
