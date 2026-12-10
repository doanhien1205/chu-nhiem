import { useState } from 'react';
import { CalendarClock, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import type { FundItem } from '../../../shared/types';
import { FUND_ITEM_KIND_LABEL, formatVND } from '../../../shared/labels';
import { useDeleteFundItem, useFundItems } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { semesterLabel } from '../../lib/semester';
import { useCurrentClass } from '../../providers/ClassContext';
import { hasPaymentsCount } from './common';
import { ItemFormModal } from './ItemFormModal';
import { ItemStatusPanel } from './ItemStatusPanel';

/** Tab "Khoản thu": danh sách khoản (thêm/sửa/xoá) + bảng trạng thái nộp tiền của khoản đang chọn. */
export function ItemsTab({ selectedId, onSelect }: { selectedId: number | null; onSelect: (id: number | null) => void }) {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const query = useFundItems(classId, showInactive);
  const del = useDeleteFundItem(classId);
  const [modal, setModal] = useState<{ item: FundItem | null } | null>(null);
  const [deleting, setDeleting] = useState<{ item: FundItem; payments: number | null } | null>(null);

  const items = query.data ?? [];
  const effectiveId = selectedId !== null && items.some((i) => i.id === selectedId) ? selectedId : (items.find((i) => i.isActive)?.id ?? items[0]?.id ?? null);

  const confirmDelete = async () => {
    if (!deleting) return;
    const force = deleting.payments !== null;
    try {
      await del.mutateAsync({ id: deleting.item.id, force });
      toast.success('Đã xoá khoản thu', {
        description: force ? `${deleting.item.name} – kèm ${deleting.payments} lần nộp và giao dịch thu liên kết` : deleting.item.name,
      });
      if (effectiveId === deleting.item.id) onSelect(null);
      setDeleting(null);
    } catch (e) {
      const n = hasPaymentsCount(e);
      if (n !== null && !force) {
        setDeleting({ item: deleting.item, payments: n });
        return;
      }
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <Card flush className="self-start">
        <CardHeader
          divider
          icon={<ListChecks />}
          title="Khoản thu"
          actions={
            <Button size="sm" leftIcon={<Plus />} onClick={() => setModal({ item: null })}>
              Thêm
            </Button>
          }
        />
        <div className="border-b border-border px-4 py-2">
          <Checkbox label="Hiện cả khoản ngừng hoạt động" checked={showInactive} onCheckedChange={setShowInactive} />
        </div>
        {query.isError ? (
          <div className="p-4">
            <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} compact />
          </div>
        ) : query.isPending ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            size="sm"
            title="Chưa có khoản thu"
            description="Thêm quỹ lớp, bảo hiểm, đồng phục… rồi ghi nhận nộp tiền cho từng học sinh."
            action={
              <Button size="sm" leftIcon={<Plus />} onClick={() => setModal({ item: null })}>
                Thêm khoản thu
              </Button>
            }
          />
        ) : (
          <ul className="flex max-h-[70vh] flex-col divide-y divide-border overflow-y-auto scrollbar-thin" aria-label="Danh sách khoản thu">
            {items.map((it) => {
              const active = it.id === effectiveId;
              return (
                <li key={it.id} className={cn('group relative', active && 'bg-brand-50 dark:bg-brand-950/60')}>
                  <button
                    type="button"
                    onClick={() => onSelect(it.id)}
                    aria-current={active || undefined}
                    className="w-full px-4 py-3 pr-20 text-left hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600"
                  >
                    <p className={cn('font-medium', !it.isActive && 'text-fg-muted')}>{it.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
                      <span className="font-semibold tabular-nums text-fg">{formatVND(it.amount)}</span>
                      <span>{FUND_ITEM_KIND_LABEL[it.kind]}</span>
                      {it.semester !== null && <span>{semesterLabel(it.semester)}</span>}
                      {it.dueDate && (
                        <span className="inline-flex items-center gap-0.5">
                          <CalendarClock className="size-3" aria-hidden="true" />
                          {formatDate(it.dueDate)}
                        </span>
                      )}
                      {!it.isActive && (
                        <Badge size="sm" tone="neutral">
                          Ngừng
                        </Badge>
                      )}
                    </p>
                  </button>
                  <div className="absolute top-2 right-2 flex gap-0.5">
                    <Button size="icon-sm" variant="ghost" aria-label={`Sửa ${it.name}`} title="Sửa" onClick={() => setModal({ item: it })}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="hover:text-danger-600"
                      aria-label={`Xoá ${it.name}`}
                      title="Xoá"
                      onClick={() => setDeleting({ item: it, payments: null })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="min-w-0">
        {effectiveId !== null ? (
          <ItemStatusPanel key={effectiveId} itemId={effectiveId} />
        ) : (
          !query.isPending && (
            <Card>
              <EmptyState size="sm" title="Chọn một khoản thu" description="Bảng trạng thái nộp tiền của từng học sinh sẽ hiện ở đây." />
            </Card>
          )
        )}
      </div>

      {modal && <ItemFormModal item={modal.item} onClose={() => setModal(null)} onSaved={(saved) => onSelect(saved.id)} />}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title={deleting?.payments !== null && deleting?.payments !== undefined ? `Xoá kèm ${deleting.payments} lần nộp?` : 'Xoá khoản thu này?'}
        description={
          deleting
            ? deleting.payments !== null
              ? `“${deleting.item.name}” đã có ${deleting.payments} lần nộp tiền. Xoá khoản thu sẽ xoá luôn các lần nộp và giao dịch thu tự sinh trong sổ quỹ – số dư quỹ sẽ thay đổi.`
              : `“${deleting.item.name}” – ${formatVND(deleting.item.amount)}/học sinh.`
            : undefined
        }
        confirmLabel={deleting?.payments !== null && deleting?.payments !== undefined ? 'Xoá kèm nộp tiền' : 'Xoá'}
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
