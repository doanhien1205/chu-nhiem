import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Check, FilePlus2, FileText, Trash2, X } from 'lucide-react';
import type { LeaveRequest, LeaveSessions, LeaveStatus } from '../../../shared/types';
import { leaveRequestInputSchema } from '../../../shared/schemas';
import { GUARDIAN_RELATION_LABEL, LEAVE_SESSIONS_LABEL, LEAVE_STATUS_LABEL } from '../../../shared/labels';
import { useCreateLeaveRequest, useDecideLeave, useDeleteLeaveRequest, useLeaveRequests, useStudent, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { DataTable, type Column } from '../../components/ui/Table';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDate, formatDateTime } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { StudentPicker } from '../violations/StudentPicker';
import { LEAVE_SOURCE_LABEL, LEAVE_STATUSES, LeaveStatusBadge, issuesToErrors } from './shared';

const STATUS_OPTIONS: ReadonlyArray<SelectOption<LeaveStatus>> = LEAVE_STATUSES.map((s) => ({ value: s, label: LEAVE_STATUS_LABEL[s] }));
const SESSION_OPTIONS: ReadonlyArray<SelectOption<LeaveSessions>> = (['ca_ngay', 'sang', 'chieu'] as const).map((s) => ({ value: s, label: LEAVE_SESSIONS_LABEL[s] }));

function rangeText(r: Pick<LeaveRequest, 'fromDate' | 'toDate'>): string {
  return r.fromDate === r.toDate ? formatDate(r.fromDate) : `${formatDate(r.fromDate)} – ${formatDate(r.toDate)}`;
}

/** Tab "Xin phép": đơn xin phép nghỉ học (từ cổng phụ huynh hoặc GVCN ghi nhận). */
export function LeaveTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const [status, setStatus] = useState<LeaveStatus | ''>('cho_duyet');
  const q = useLeaveRequests(classId, { status: status || undefined });
  const remove = useDeleteLeaveRequest(classId);
  const [deciding, setDeciding] = useState<{ item: LeaveRequest; status: 'da_duyet' | 'tu_choi' } | null>(null);
  const [deleting, setDeleting] = useState<LeaveRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id), [q.data]);

  const doDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
      toast.success('Đã xoá đơn xin phép');
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const columns: Column<LeaveRequest>[] = [
    {
      key: 'student',
      header: 'Học sinh',
      cell: (r) => (
        <div>
          <Link to={`/hoc-sinh/${r.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600">
            {r.studentName ?? `#${r.studentId}`}
          </Link>
          {r.guardianName && <p className="text-xs text-fg-muted">PH: {r.guardianName}</p>}
        </div>
      ),
    },
    { key: 'range', header: 'Thời gian nghỉ', nowrap: true, cell: (r) => <span className="tabular-nums">{rangeText(r)}</span> },
    { key: 'sessions', header: 'Buổi', nowrap: true, cell: (r) => LEAVE_SESSIONS_LABEL[r.sessions] },
    {
      key: 'reason',
      header: 'Lý do',
      cell: (r) => (
        <div className="max-w-xs">
          <p className="line-clamp-3 text-sm">{r.reason}</p>
          {r.teacherNote && <p className="mt-0.5 text-xs text-fg-muted">GVCN: {r.teacherNote}</p>}
        </div>
      ),
    },
    {
      key: 'source',
      header: 'Nguồn',
      hideBelow: 'md',
      cell: (r) => (
        <div>
          <Badge size="sm" tone={r.source === 'portal' ? 'info' : 'neutral'}>
            {LEAVE_SOURCE_LABEL[r.source]}
          </Badge>
          <p className="mt-0.5 text-xs text-fg-subtle">{formatDateTime(r.createdAt)}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Trạng thái', cell: (r) => <LeaveStatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {r.status !== 'da_duyet' && (
            <Button size="xs" variant="secondary" leftIcon={<Check />} onClick={() => setDeciding({ item: r, status: 'da_duyet' })}>
              Duyệt
            </Button>
          )}
          {r.status === 'cho_duyet' && (
            <Button size="xs" variant="ghost" leftIcon={<X />} onClick={() => setDeciding({ item: r, status: 'tu_choi' })}>
              Từ chối
            </Button>
          )}
          <Button size="icon-sm" variant="ghost" aria-label="Xoá đơn" onClick={() => setDeleting(r)}>
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Select label="Trạng thái" options={STATUS_OPTIONS} value={status} placeholder="Tất cả trạng thái" onValueChange={setStatus} containerClassName="w-56" />
        <Button leftIcon={<FilePlus2 />} onClick={() => setCreating(true)}>
          Ghi nhận đơn
        </Button>
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <Card flush>
          <DataTable
            bare
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            loading={q.isPending}
            emptyIcon={<FileText />}
            emptyTitle={status === 'cho_duyet' ? 'Không có đơn chờ duyệt' : 'Không có đơn xin phép'}
            emptyDescription="Phụ huynh gửi đơn qua cổng phụ huynh; GVCN có thể ghi nhận đơn giấy / qua điện thoại."
          />
        </Card>
      )}

      {deciding && <DecideModal classId={classId} item={deciding.item} status={deciding.status} onClose={() => setDeciding(null)} />}
      {creating && <CreateLeaveModal classId={classId} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá đơn xin phép?"
        description={
          deleting
            ? `Đơn của ${deleting.studentName ?? 'học sinh'} (${rangeText(deleting)}) sẽ bị xoá.${deleting.status === 'da_duyet' ? ' Các buổi nghỉ có phép đã tạo tự động từ đơn này cũng bị xoá khỏi chuyên cần.' : ''}`
            : undefined
        }
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function DecideModal({ classId, item, status, onClose }: { classId: number; item: LeaveRequest; status: 'da_duyet' | 'tu_choi'; onClose: () => void }) {
  const toast = useToast();
  const decide = useDecideLeave(classId);
  const [note, setNote] = useState(item.teacherNote);
  const approve = status === 'da_duyet';
  const submit = async () => {
    try {
      await decide.mutateAsync({ id: item.id, body: { status, teacherNote: note } });
      toast.success(approve ? 'Đã duyệt đơn' : 'Đã từ chối đơn', {
        description: approve ? 'Đã ghi nghỉ có phép vào chuyên cần cho các ngày trong đơn.' : undefined,
      });
      onClose();
    } catch (e) {
      toast.error('Không cập nhật được đơn', { description: errorMessage(e) });
    }
  };
  return (
    <Modal
      open
      onClose={() => !decide.isPending && onClose()}
      title={approve ? 'Duyệt đơn xin phép' : 'Từ chối đơn xin phép'}
      description={`${item.studentName ?? 'Học sinh'} · ${rangeText(item)} · ${LEAVE_SESSIONS_LABEL[item.sessions]}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={decide.isPending}>
            Huỷ
          </Button>
          <Button variant={approve ? 'primary' : 'danger'} onClick={() => void submit()} loading={decide.isPending}>
            {approve ? 'Duyệt' : 'Từ chối'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="rounded-md bg-surface-muted p-3 text-sm whitespace-pre-wrap">{item.reason}</div>
        <Textarea label="Ghi chú của GVCN" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Phụ huynh xem được ghi chú này trên cổng." />
        {approve ? (
          <Callout tone="info" compact>
            Duyệt đơn sẽ tự tạo bản ghi chuyên cần <strong>nghỉ có phép</strong> cho từng ngày học (thứ 2–7) trong khoảng, theo buổi đã chọn.
          </Callout>
        ) : (
          <Callout tone="warning" compact>
            Từ chối không tạo chuyên cần. Nếu học sinh vẫn nghỉ, hãy điểm danh ở trang Chuyên cần.
          </Callout>
        )}
      </div>
    </Modal>
  );
}

interface CreateForm {
  studentIds: number[];
  guardianId: number | null;
  fromDate: string;
  toDate: string;
  sessions: LeaveSessions;
  reason: string;
  approve: boolean;
  teacherNote: string;
}

function CreateLeaveModal({ classId, onClose }: { classId: number; onClose: () => void }) {
  const { today } = useCurrentClass();
  const toast = useToast();
  const create = useCreateLeaveRequest(classId);
  const students = useStudents(classId, { status: 'active' });
  const [form, setForm] = useState<CreateForm>({ studentIds: [], guardianId: null, fromDate: today, toDate: today, sessions: 'ca_ngay', reason: '', approve: true, teacherNote: '' });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const studentId = form.studentIds[0] ?? null;
  const detail = useStudent(studentId);
  const guardianOptions: SelectOption<number>[] = (detail.data?.guardians ?? []).map((g) => ({
    value: g.id,
    label: `${g.name} (${GUARDIAN_RELATION_LABEL[g.relation]})`,
  }));
  const set = <K extends keyof CreateForm>(k: K, v: CreateForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const parsed = leaveRequestInputSchema.safeParse({
      studentId: studentId ?? 0,
      guardianId: form.guardianId,
      fromDate: form.fromDate,
      toDate: form.toDate,
      sessions: form.sessions,
      reason: form.reason,
      approve: form.approve,
      teacherNote: form.teacherNote,
    });
    const errs = parsed.success ? {} : issuesToErrors<string>(parsed.error.issues);
    if (!studentId) errs.studentId = 'Chọn học sinh';
    if (form.toDate < form.fromDate) errs.toDate = 'Ngày kết thúc phải sau ngày bắt đầu';
    if (!parsed.success || Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    try {
      await create.mutateAsync(parsed.data);
      toast.success('Đã ghi nhận đơn', { description: form.approve ? 'Đã duyệt và ghi nghỉ có phép vào chuyên cần.' : 'Đơn ở trạng thái chờ duyệt.' });
      onClose();
    } catch (e) {
      toast.error('Không ghi nhận được', { description: errorMessage(e) });
    }
  };

  return (
    <Modal
      open
      size="lg"
      onClose={() => !create.isPending && onClose()}
      title="Ghi nhận đơn xin phép"
      description="Dùng cho đơn giấy, cuộc gọi hoặc tin nhắn phụ huynh gửi trực tiếp cho GVCN."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} loading={create.isPending}>
            Lưu đơn
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <StudentPicker
          single
          students={students.data ?? []}
          loading={students.isPending}
          value={form.studentIds}
          onChange={(ids) => {
            set('studentIds', ids);
            set('guardianId', null);
          }}
          error={errors.studentId}
        />
        {studentId && (
          <Select
            label="Phụ huynh xin phép"
            options={guardianOptions}
            value={form.guardianId}
            placeholder={detail.isPending ? 'Đang tải…' : '— Không ghi —'}
            onValueChange={(v) => set('guardianId', v === '' ? null : v)}
          />
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <DateInput
            label="Từ ngày"
            required
            value={form.fromDate}
            onValueChange={(v) => {
              const d = v ?? today;
              setForm((f) => ({ ...f, fromDate: d, toDate: f.toDate < d ? d : f.toDate }));
            }}
            error={errors.fromDate}
          />
          <DateInput label="Đến ngày" required value={form.toDate} min={form.fromDate} onValueChange={(v) => set('toDate', v ?? form.fromDate)} error={errors.toDate} />
          <Select label="Buổi" options={SESSION_OPTIONS} value={form.sessions} onValueChange={(v) => v && set('sessions', v)} />
        </div>
        <Textarea label="Lý do" required rows={3} value={form.reason} onChange={(e) => set('reason', e.target.value)} maxLength={1000} error={errors.reason} />
        <Textarea label="Ghi chú GVCN" rows={2} value={form.teacherNote} onChange={(e) => set('teacherNote', e.target.value)} maxLength={1000} />
        <Switch
          checked={form.approve}
          onCheckedChange={(v) => set('approve', v)}
          label="Duyệt luôn"
          description="Tự ghi nghỉ có phép vào chuyên cần cho các ngày học (thứ 2–7) trong khoảng."
        />
      </div>
    </Modal>
  );
}
