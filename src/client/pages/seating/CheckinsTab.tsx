/** Thẻ "Check-in hôm nay": danh sách giờ vào + nguồn, check-in thủ công, xoá. */
import { useMemo, useState } from 'react';
import { LogIn, Plus, Trash2 } from 'lucide-react';
import type { Checkin, ClassDevice, Student } from '../../../shared/types';
import { CHECKIN_SOURCE_LABEL } from '../../../shared/labels';
import { useCheckins, useCreateCheckins, useDeleteCheckin } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Checkbox } from '../../components/ui/Checkbox';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { formatDate, formatWeekdayDate, matchesSearch } from '../../lib/format';

function ManualCheckinModal({
  open,
  onClose,
  classId,
  candidates,
}: {
  open: boolean;
  onClose: () => void;
  classId: number;
  candidates: ReadonlyArray<Student>;
}) {
  const create = useCreateCheckins(classId);
  const toast = useToast();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState('');
  const shown = candidates.filter((s) => matchesSearch(`${s.fullName} ${s.code}`, search));
  const close = () => {
    setPicked(new Set());
    setSearch('');
    onClose();
  };
  const submit = async () => {
    try {
      await create.mutateAsync({ studentIds: [...picked], note: 'GVCN ghi nhận' });
      toast.success(`Đã check-in ${picked.size} học sinh`);
      close();
    } catch (e) {
      toast.error('Không check-in được', { description: errorMessage(e) });
    }
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title="Check-in thủ công"
      description="Ghi nhận học sinh có mặt tại lớp vào thời điểm hiện tại."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} loading={create.isPending} disabled={picked.size === 0}>
            Check-in {picked.size > 0 ? `(${picked.size})` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <SearchInput value={search} onValueChange={setSearch} placeholder="Tìm học sinh…" />
        <div className="flex items-center justify-between text-xs text-fg-muted">
          <span>{candidates.length} học sinh chưa check-in</span>
          <Button size="xs" variant="link" onClick={() => setPicked(new Set(shown.map((s) => s.id)))}>
            Chọn tất cả đang hiện
          </Button>
        </div>
        <ul className="max-h-80 space-y-1 overflow-y-auto scrollbar-thin">
          {shown.map((s) => (
            <li key={s.id}>
              <Checkbox
                label={`${s.fullName} (${s.code})`}
                checked={picked.has(s.id)}
                onCheckedChange={(on) =>
                  setPicked((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(s.id);
                    else next.delete(s.id);
                    return next;
                  })
                }
              />
            </li>
          ))}
          {shown.length === 0 && <li className="text-sm text-fg-muted">Không có học sinh phù hợp.</li>}
        </ul>
      </div>
    </Modal>
  );
}

export function CheckinsTab({ classId, today, students, devices }: { classId: number; today: string; students: ReadonlyArray<Student>; devices: ReadonlyArray<ClassDevice> }) {
  const q = useCheckins(classId, today);
  const del = useDeleteCheckin(classId);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Checkin | null>(null);
  const deviceName = useMemo(() => new Map(devices.map((d) => [d.id, d.name])), [devices]);
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => a.at.localeCompare(b.at)), [q.data]);
  const checkedIds = new Set(rows.map((c) => c.studentId));
  const candidates = students.filter((s) => s.status === 'active' && !checkedIds.has(s.id));

  const columns: ReadonlyArray<Column<Checkin>> = [
    { key: 'at', header: 'Giờ vào', nowrap: true, cell: (c) => <span className="font-medium tabular">{formatDate(c.at, 'HH:mm')}</span> },
    { key: 'studentName', header: 'Học sinh' },
    {
      key: 'source',
      header: 'Nguồn',
      cell: (c) => (
        <span className="flex flex-wrap items-center gap-1">
          <Badge size="sm" tone={c.source === 'manual' ? 'neutral' : 'brand'}>
            {CHECKIN_SOURCE_LABEL[c.source]}
          </Badge>
          {c.deviceId !== null && <span className="text-xs text-fg-muted">{deviceName.get(c.deviceId) ?? `thiết bị #${c.deviceId}`}</span>}
        </span>
      ),
    },
    { key: 'note', header: 'Ghi chú', hideBelow: 'md', cell: (c) => <span className="text-fg-muted">{c.note}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      cell: (c) => (
        <Button size="icon-sm" variant="ghost" className="text-danger-600" aria-label={`Xoá check-in của ${c.studentName}`} title="Xoá" onClick={() => setToDelete(c)}>
          <Trash2 />
        </Button>
      ),
    },
  ];

  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg-muted">
          {formatWeekdayDate(today)} · {rows.length} lượt check-in, {candidates.length} học sinh chưa check-in.
        </p>
        <Button size="sm" leftIcon={<Plus />} onClick={() => setOpen(true)}>
          Check-in thủ công
        </Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(c) => c.id}
        loading={q.isPending}
        emptyIcon={<LogIn />}
        emptyTitle="Chưa có check-in hôm nay"
        emptyDescription="Đầu đọc thẻ/QR gửi check-in qua /api/iot/checkin, hoặc ghi nhận thủ công."
      />
      <ManualCheckinModal open={open} onClose={() => setOpen(false)} classId={classId} candidates={candidates} />
      <ConfirmDialog
        open={toDelete !== null}
        tone="danger"
        title="Xoá lượt check-in?"
        description={toDelete ? `${toDelete.studentName} lúc ${formatDate(toDelete.at, 'HH:mm')}` : undefined}
        confirmLabel="Xoá"
        loading={del.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await del.mutateAsync(toDelete.id);
            toast.success('Đã xoá lượt check-in');
            setToDelete(null);
          } catch (e) {
            toast.error('Không xoá được', { description: errorMessage(e) });
          }
        }}
      />
    </div>
  );
}
