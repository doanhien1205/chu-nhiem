import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Megaphone, Pencil, Pin, Plus, Send, Trash2 } from 'lucide-react';
import type { Announcement, AnnouncementAudience } from '../../../shared/types';
import { announcementInputSchema } from '../../../shared/schemas';
import { ANNOUNCEMENT_AUDIENCE_LABEL, CHANNEL_LABEL } from '../../../shared/labels';
import {
  useAnnouncements,
  useCreateAnnouncement,
  useDeleteAnnouncement,
  useSendAnnouncement,
  useSettings,
  useStudents,
  useUpdateAnnouncement,
} from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { Switch } from '../../components/ui/Switch';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate, formatDateTime, toISODate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { issuesToErrors } from './shared';

const AUDIENCE_OPTIONS: ReadonlyArray<SelectOption<AnnouncementAudience>> = (['tat_ca', 'phu_huynh', 'hoc_sinh'] as const).map((a) => ({
  value: a,
  label: ANNOUNCEMENT_AUDIENCE_LABEL[a],
}));

export function isExpired(a: Announcement, nowIso: string): boolean {
  return a.expiresAt !== null && a.expiresAt < nowIso;
}

/** Ngày (local) → thời điểm cuối ngày dạng ISO */
function endOfDayIso(date: string): string {
  return new Date(`${date}T23:59:59`).toISOString();
}

/** Tab "Thông báo": thông báo của lớp (hiển thị ở cổng phụ huynh) + gửi Zalo. */
export function AnnouncementsTab() {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const navigate = useNavigate();
  const [showExpired, setShowExpired] = useState(false);
  const q = useAnnouncements(classId, showExpired);
  const students = useStudents(classId, { status: 'active' });
  const settings = useSettings();
  const provider = settings.data?.zalo.provider;
  const remove = useDeleteAnnouncement(classId);
  const send = useSendAnnouncement(classId);
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  const [sending, setSending] = useState<Announcement | null>(null);
  const nowIso = new Date().toISOString();
  const studentCount = students.data?.length ?? 0;

  const list = useMemo(
    () => [...(q.data ?? [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishAt.localeCompare(a.publishAt) || b.id - a.id),
    [q.data],
  );

  const doDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
      toast.success('Đã xoá thông báo');
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const doSend = async () => {
    if (!sending) return;
    try {
      const res = await send.mutateAsync(sending.id);
      setSending(null);
      const sent = res.results.filter((r) => r.status === 'sent').length;
      const manual = res.results.filter((r) => r.status === 'manual_pending').length;
      const failed = res.results.filter((r) => r.status === 'failed').length;
      const parts = [sent > 0 && `${sent} đã gửi`, manual > 0 && `${manual} chờ gửi thủ công`, failed > 0 && `${failed} lỗi`].filter(Boolean).join(' · ');
      const opts = {
        description: parts || 'Không có phụ huynh nào nhận tin (chưa khai báo SĐT/Zalo hoặc tắt nhận thông báo).',
        action: manual > 0 ? { label: 'Mở hàng chờ gửi', onClick: () => void navigate('/tin-nhan?tab=manual') } : undefined,
        duration: manual > 0 ? 10000 : undefined,
      };
      if (failed > 0 && sent + manual === 0) toast.error('Gửi thông báo thất bại', opts);
      else if (failed > 0) toast.warning('Đã gửi một phần', opts);
      else if (manual > 0) toast.info('Đã đưa vào hàng chờ gửi thủ công', { ...opts, description: `${parts}. Sang Tin nhắn › Chờ gửi thủ công để gửi qua Zalo cá nhân.` });
      else toast.success('Đã gửi thông báo', opts);
    } catch (e) {
      toast.error('Không gửi được thông báo', { description: errorMessage(e) });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch checked={showExpired} onCheckedChange={setShowExpired} label="Hiện thông báo đã hết hạn" size="sm" />
        <Button leftIcon={<Plus />} onClick={() => setEditing('new')}>
          Thêm thông báo
        </Button>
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
            icon={<Megaphone />}
            title="Chưa có thông báo"
            description="Thông báo hiển thị trên cổng phụ huynh và có thể gửi qua Zalo tới mọi phụ huynh."
            action={
              <Button variant="secondary" leftIcon={<Plus />} onClick={() => setEditing('new')}>
                Thêm thông báo
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((a) => {
            const expired = isExpired(a, nowIso);
            return (
              <Card key={a.id} padding="sm" className={cn(expired && 'opacity-60', a.pinned && 'border-brand-300 dark:border-brand-800')}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {a.pinned && (
                        <Badge tone="brand" size="sm" icon={<Pin />}>
                          Đã ghim
                        </Badge>
                      )}
                      <Badge size="sm">{ANNOUNCEMENT_AUDIENCE_LABEL[a.audience]}</Badge>
                      {expired && (
                        <Badge tone="neutral" size="sm" variant="outline">
                          Hết hạn
                        </Badge>
                      )}
                      {a.sentCount > 0 && (
                        <Badge tone="success" size="sm">
                          Đã gửi Zalo {a.sentCount} tin
                        </Badge>
                      )}
                    </div>
                    <h3 className="mt-1 text-base">{a.title}</h3>
                    <p className="text-xs text-fg-muted">
                      Đăng {formatDateTime(a.publishAt)}
                      {a.expiresAt && ` · Hết hạn ${formatDate(a.expiresAt)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="secondary" leftIcon={<Send />} onClick={() => setSending(a)} disabled={a.audience === 'hoc_sinh'}>
                      Gửi Zalo
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Sửa" onClick={() => setEditing(a)}>
                      <Pencil />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Xoá" onClick={() => setDeleting(a)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {a.body && <p className="mt-2 text-sm whitespace-pre-wrap">{a.body}</p>}
              </Card>
            );
          })}
        </div>
      )}

      {editing !== null && <AnnouncementFormModal classId={classId} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá thông báo?"
        description={deleting ? `"${deleting.title}" sẽ bị gỡ khỏi cổng phụ huynh và xoá vĩnh viễn.` : undefined}
        confirmLabel="Xoá"
        loading={remove.isPending}
        onConfirm={doDelete}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={sending !== null}
        title="Gửi thông báo qua Zalo?"
        description={
          sending
            ? `"${sending.title}" sẽ được gửi tới phụ huynh chính của ${studentCount} học sinh đang học (bằng mẫu "Thông báo chung").`
            : undefined
        }
        confirmLabel="Gửi"
        loading={send.isPending}
        onConfirm={doSend}
        onCancel={() => setSending(null)}
      >
        {provider && <p className="text-fg-muted">Kênh gửi hiện tại: {CHANNEL_LABEL[provider]}.</p>}
        {provider === 'manual' && (
          <p className="mt-1 text-warning-700">Kênh thủ công: tin được đưa vào hàng chờ ở Tin nhắn › Chờ gửi thủ công, bạn cần gửi từng tin qua Zalo cá nhân.</p>
        )}
        {sending && sending.sentCount > 0 && <p className="mt-1 text-warning-700">Thông báo này đã được gửi {sending.sentCount} tin trước đó.</p>}
      </ConfirmDialog>
    </div>
  );
}

interface FormState {
  title: string;
  body: string;
  audience: AnnouncementAudience;
  pinned: boolean;
  expiresOn: string | null;
}

function AnnouncementFormModal({ classId, item, onClose }: { classId: number; item: Announcement | null; onClose: () => void }) {
  const toast = useToast();
  const create = useCreateAnnouncement(classId);
  const update = useUpdateAnnouncement(classId);
  const [form, setForm] = useState<FormState>(() => ({
    title: item?.title ?? '',
    body: item?.body ?? '',
    audience: item?.audience ?? 'tat_ca',
    pinned: item?.pinned ?? false,
    expiresOn: item?.expiresAt ? toISODate(new Date(item.expiresAt)) : null,
  }));
  const [errors, setErrors] = useState<Partial<Record<'title' | 'body' | 'expiresAt', string>>>({});
  const saving = create.isPending || update.isPending;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const parsed = announcementInputSchema.safeParse({
      title: form.title,
      body: form.body,
      audience: form.audience,
      pinned: form.pinned,
      expiresAt: form.expiresOn ? endOfDayIso(form.expiresOn) : null,
    });
    if (!parsed.success) {
      setErrors(issuesToErrors<'title' | 'body' | 'expiresAt'>(parsed.error.issues));
      return;
    }
    const { publishAt: _publishAt, ...body } = parsed.data;
    try {
      if (item) await update.mutateAsync({ id: item.id, body });
      else await create.mutateAsync(body);
      toast.success(item ? 'Đã cập nhật thông báo' : 'Đã thêm thông báo');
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
      title={item ? 'Sửa thông báo' : 'Thêm thông báo'}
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
        <Input label="Tiêu đề" required value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} error={errors.title} autoFocus />
        <Textarea label="Nội dung" rows={7} value={form.body} onChange={(e) => set('body', e.target.value)} maxLength={5000} showCount error={errors.body} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Đối tượng" options={AUDIENCE_OPTIONS} value={form.audience} onValueChange={(v) => v && set('audience', v)} />
          <DateInput label="Hết hạn (tuỳ chọn)" value={form.expiresOn} onValueChange={(v) => set('expiresOn', v)} error={errors.expiresAt} hint="Sau ngày này thông báo được ẩn khỏi cổng." />
        </div>
        <Switch checked={form.pinned} onCheckedChange={(v) => set('pinned', v)} label="Ghim lên đầu" description="Thông báo ghim luôn hiển thị trước." />
        {form.audience === 'hoc_sinh' && (
          <Callout tone="info" compact>
            Thông báo dành cho học sinh không gửi Zalo tới phụ huynh.
          </Callout>
        )}
      </div>
    </Modal>
  );
}
