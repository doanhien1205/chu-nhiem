import { useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { CalendarClock, Pencil, Plus, Printer, Trash2, Users } from 'lucide-react';
import type { JournalEntry, JournalKind } from '../../../shared/types';
import { journalEntryInputSchema } from '../../../shared/schemas';
import { JOURNAL_KIND_LABEL } from '../../../shared/labels';
import { useCreateJournalEntry, useDeleteJournalEntry, useJournal, useStudents, useUpdateJournalEntry } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { formatDate, formatWeekdayDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { ChipInput } from './ChipInput';
import { JournalKindBadge, MEETING_KIND_OPTIONS, issuesToErrors } from './shared';

/** Tab "Sinh hoạt & họp": sinh hoạt lớp, họp phụ huynh, sự kiện, ghi chú; in biên bản. */
export function MeetingsTab() {
  const { classId, classInfo } = useCurrentClass();
  const toast = useToast();
  const [kind, setKind] = useState<JournalKind | ''>('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const q = useJournal(classId, { kind: kind || undefined, from: from ?? undefined, to: to ?? undefined });
  const remove = useDeleteJournalEntry(classId);
  const [editing, setEditing] = useState<JournalEntry | 'new' | null>(null);
  const [deleting, setDeleting] = useState<JournalEntry | null>(null);
  const [printing, setPrinting] = useState<JournalEntry | null>(null);

  const list = useMemo(
    () => (q.data ?? []).filter((e) => e.kind !== 'tuan').sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
    [q.data],
  );

  const print = (e: JournalEntry) => {
    flushSync(() => setPrinting(e));
    window.print();
  };

  const doDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
      toast.success('Đã xoá');
    } catch (err) {
      toast.error('Không xoá được', { description: errorMessage(err) });
    }
  };

  return (
    <>
      <div className="flex flex-col gap-4" data-print-hide>
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Loại"
            options={MEETING_KIND_OPTIONS}
            value={kind}
            placeholder="Tất cả loại"
            onValueChange={(v) => setKind(v)}
            containerClassName="w-56"
          />
          <DateInput label="Từ ngày" value={from} onValueChange={setFrom} max={to ?? undefined} />
          <DateInput label="Đến ngày" value={to} onValueChange={setTo} min={from ?? undefined} />
          <div className="ml-auto">
            <Button leftIcon={<Plus />} onClick={() => setEditing('new')}>
              Thêm biên bản / ghi chú
            </Button>
          </div>
        </div>

        {q.isPending ? (
          <Card>
            <SkeletonText lines={8} />
          </Card>
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : list.length === 0 ? (
          <Card flush>
            <EmptyState
              icon={<Users />}
              title="Chưa có biên bản nào"
              description="Ghi lại buổi sinh hoạt lớp, họp phụ huynh, sự kiện hoặc ghi chú công tác chủ nhiệm."
              action={
                <Button variant="secondary" leftIcon={<Plus />} onClick={() => setEditing('new')}>
                  Thêm mới
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {list.map((e) => (
              <Card key={e.id} padding="sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <JournalKindBadge kind={e.kind} />
                      <span className="inline-flex items-center gap-1 text-xs text-fg-muted tabular-nums">
                        <CalendarClock className="size-3.5" aria-hidden="true" />
                        {formatWeekdayDate(e.date)}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base">{e.title || JOURNAL_KIND_LABEL[e.kind]}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" leftIcon={<Printer />} onClick={() => print(e)}>
                      In biên bản
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Sửa" onClick={() => setEditing(e)}>
                      <Pencil />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Xoá" onClick={() => setDeleting(e)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {e.content && <p className="mt-2 line-clamp-4 text-sm whitespace-pre-wrap text-fg-muted">{e.content}</p>}
                {e.planNext && (
                  <p className="mt-2 text-sm">
                    <span className="font-medium">Kết luận / kế hoạch: </span>
                    <span className="whitespace-pre-wrap text-fg-muted">{e.planNext}</span>
                  </p>
                )}
                {e.attendees.length > 0 && <p className="mt-2 text-xs text-fg-subtle">Thành phần: {e.attendees.join(', ')}</p>}
              </Card>
            ))}
          </div>
        )}
      </div>

      {printing && <MinutesPrint entry={printing} className={classInfo.name} schoolName={classInfo.schoolName} schoolYear={classInfo.schoolYear} teacherName={classInfo.teacherName} />}

      {editing !== null && <MeetingFormModal classId={classId} entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá mục này?"
        description={deleting ? `"${deleting.title || JOURNAL_KIND_LABEL[deleting.kind]}" ngày ${formatDate(deleting.date)} sẽ bị xoá vĩnh viễn.` : undefined}
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

interface FormState {
  kind: JournalKind;
  date: string;
  title: string;
  content: string;
  planNext: string;
  attendees: string[];
}

function MeetingFormModal({ classId, entry, onClose }: { classId: number; entry: JournalEntry | null; onClose: () => void }) {
  const { today } = useCurrentClass();
  const toast = useToast();
  const create = useCreateJournalEntry(classId);
  const update = useUpdateJournalEntry(classId);
  const students = useStudents(classId, { status: 'active' });
  const [form, setForm] = useState<FormState>(() => ({
    kind: entry?.kind ?? 'sinh_hoat_lop',
    date: entry?.date ?? today,
    title: entry?.title ?? '',
    content: entry?.content ?? '',
    planNext: entry?.planNext ?? '',
    attendees: entry?.attendees ?? [],
  }));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const saving = create.isPending || update.isPending;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const suggestions = useMemo(() => {
    const names = (students.data ?? []).map((s) => s.fullName);
    if (form.kind === 'hop_phu_huynh') return ['GVCN', 'Đại diện Ban đại diện CMHS', ...names.map((n) => `Phụ huynh em ${n}`)];
    return ['GVCN', ...names];
  }, [students.data, form.kind]);

  const submit = async () => {
    const parsed = journalEntryInputSchema.safeParse({ ...form, weekStart: null });
    if (!parsed.success) {
      setErrors(issuesToErrors<keyof FormState>(parsed.error.issues));
      return;
    }
    try {
      if (entry) await update.mutateAsync({ id: entry.id, body: parsed.data });
      else await create.mutateAsync(parsed.data);
      toast.success(entry ? 'Đã cập nhật' : 'Đã thêm');
      onClose();
    } catch (e) {
      toast.error('Không lưu được', { description: errorMessage(e) });
    }
  };

  return (
    <Modal
      open
      size="lg"
      onClose={() => !saving && onClose()}
      title={entry ? 'Sửa biên bản / ghi chú' : 'Thêm biên bản / ghi chú'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} loading={saving}>
            Lưu
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Loại" options={MEETING_KIND_OPTIONS} value={form.kind} onValueChange={(v) => v && set('kind', v)} required />
          <DateInput label="Ngày" value={form.date} onValueChange={(v) => set('date', v ?? '')} error={errors.date} required />
        </div>
        <Input
          label="Tiêu đề"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          maxLength={200}
          error={errors.title}
          placeholder={form.kind === 'hop_phu_huynh' ? 'VD: Họp phụ huynh đầu năm học' : 'VD: Sinh hoạt lớp tuần 10'}
        />
        <Textarea label="Nội dung" rows={8} value={form.content} onChange={(e) => set('content', e.target.value)} maxLength={20000} error={errors.content} />
        <Textarea label="Kết luận / kế hoạch" rows={4} value={form.planNext} onChange={(e) => set('planNext', e.target.value)} maxLength={5000} error={errors.planNext} />
        <ChipInput
          label="Thành phần tham dự"
          value={form.attendees}
          onChange={(v) => set('attendees', v)}
          suggestions={suggestions}
          hint={form.kind === 'hop_phu_huynh' ? 'Gõ tên phụ huynh (gợi ý theo tên học sinh), Enter để thêm.' : 'Enter hoặc dấu phẩy để thêm.'}
        />
        {form.kind === 'hop_phu_huynh' && (
          <Callout tone="info" compact>
            Sau buổi họp, có thể ghi nhận trao đổi riêng với từng phụ huynh ở tab "Liên lạc PH" (kênh Họp phụ huynh) để lưu dấu vết.
          </Callout>
        )}
      </div>
    </Modal>
  );
}

interface MinutesPrintProps {
  entry: JournalEntry;
  className: string;
  schoolName: string;
  schoolYear: string;
  teacherName: string;
}

/** Vùng in biên bản (chỉ hiện khi in – `.print-only`). */
function MinutesPrint({ entry, className, schoolName, schoolYear, teacherName }: MinutesPrintProps) {
  const heading =
    entry.kind === 'hop_phu_huynh' ? 'BIÊN BẢN HỌP PHỤ HUYNH HỌC SINH' : entry.kind === 'sinh_hoat_lop' ? 'BIÊN BẢN SINH HOẠT LỚP' : JOURNAL_KIND_LABEL[entry.kind].toUpperCase();
  const [y, m, d] = entry.date.split('-');
  return (
    <div className="print-only text-[13px] leading-relaxed text-black">
      <div className="grid grid-cols-2 gap-4 text-center">
        <div>
          <p className="uppercase">{schoolName || 'Trường THCS'}</p>
          <p className="font-semibold">LỚP {className}</p>
          <p>Năm học {schoolYear}</p>
        </div>
        <div>
          <p className="font-semibold">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
          <p className="font-semibold underline">Độc lập – Tự do – Hạnh phúc</p>
        </div>
      </div>
      <h1 className="mt-6 text-center text-lg font-bold">{heading}</h1>
      {entry.title && <p className="text-center italic">({entry.title})</p>}
      <p className="mt-4">
        Thời gian: ngày {d} tháng {m} năm {y}.
      </p>
      <p>Địa điểm: Phòng học lớp {className}.</p>
      <p>Thành phần tham dự: {entry.attendees.length > 0 ? entry.attendees.join(', ') : '…………………………………………………'}</p>
      <p className="mt-3 font-semibold">I. Nội dung</p>
      <p className="whitespace-pre-wrap">{entry.content || '……………………………………………………………………'}</p>
      <p className="mt-3 font-semibold">II. Kết luận / kế hoạch</p>
      <p className="whitespace-pre-wrap">{entry.planNext || '……………………………………………………………………'}</p>
      <p className="mt-3">Buổi {entry.kind === 'hop_phu_huynh' ? 'họp' : 'sinh hoạt'} kết thúc vào lúc …… giờ …… cùng ngày.</p>
      <div className="mt-8 grid grid-cols-2 gap-6 text-center print-avoid-break">
        <div>
          <p className="font-semibold">THƯ KÝ</p>
          <p className="italic">(Ký, ghi rõ họ tên)</p>
          <div className="h-20" />
        </div>
        <div>
          <p className="font-semibold">CHỦ TOẠ</p>
          <p className="italic">(Ký, ghi rõ họ tên)</p>
          <div className="h-20" />
          <p>{teacherName}</p>
        </div>
      </div>
    </div>
  );
}
