import { useMemo, useState } from 'react';
import { BadgeCheck, CircleSlash, HandCoins, Users } from 'lucide-react';
import type { FundItemStatus, FundPaymentStatus } from '../../../shared/types';
import { FUND_ITEM_KIND_LABEL, FUND_PAYMENT_STATUS_LABEL, formatVND } from '../../../shared/labels';
import { useFundItemStatus, useRecordPayment, useRecordPaymentsBulk } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchInput } from '../../components/ui/SearchInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate, matchesSearch } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { FundStatusBadge, ProgressBar, STATUS_ORDER } from './common';
import { PaymentList, PaymentModal, remainingOf, usePaymentDeleter } from './PaymentModal';

type StudentStatusRow = FundItemStatus['students'][number];

const STATUS_FILTER_OPTIONS: ReadonlyArray<SelectOption<FundPaymentStatus | 'con_thieu'>> = [
  { value: 'con_thieu', label: 'Còn thiếu (chưa + thiếu)' },
  ...STATUS_ORDER.map((s) => ({ value: s, label: FUND_PAYMENT_STATUS_LABEL[s] })),
];

const BULK_CHUNK = 100;

/** Bảng trạng thái nộp tiền của một khoản thu: ghi nhận đủ/một phần/miễn, chọn nhiều để ghi nhận hàng loạt. */
export function ItemStatusPanel({ itemId }: { itemId: number }) {
  const { classId, today } = useCurrentClass();
  const toast = useToast();
  const query = useFundItemStatus(itemId);
  const record = useRecordPayment(classId);
  const bulk = useRecordPaymentsBulk(classId);
  const deleter = usePaymentDeleter();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FundPaymentStatus | 'con_thieu' | ''>('');
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [bulkDate, setBulkDate] = useState(today);
  const [busyStudent, setBusyStudent] = useState<number | null>(null);
  const [modalStudent, setModalStudent] = useState<number | null>(null);

  const data = query.data;
  const item = data?.item;

  const rows = useMemo(() => {
    const list = data?.students ?? [];
    return list
      .map((s, i) => ({ ...s, stt: i + 1 }))
      .filter((s) => matchesSearch(s.studentName, search))
      .filter((s) => {
        if (statusFilter === '') return true;
        if (statusFilter === 'con_thieu') return s.status === 'chua' || s.status === 'thieu';
        return s.status === statusFilter;
      });
  }, [data, search, statusFilter]);

  // chỉ học sinh "chưa nộp" mới chọn được để ghi nhận nộp đủ hàng loạt (tránh ghi trùng cho người đã nộp một phần)
  const selectable = rows.filter((r) => r.status === 'chua');
  const selectedIds = (data?.students ?? []).filter((s) => selected.has(s.studentId) && s.status === 'chua').map((s) => s.studentId);
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.studentId));
  const someSelected = selectable.some((r) => selected.has(r.studentId));

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  if (!data || !item) return <SkeletonTable rows={8} cols={6} />;

  const remainingTotal = Math.max(0, data.expectedTotal - data.collected);

  const payFull = async (s: StudentStatusRow) => {
    const amount = remainingOf(s);
    if (amount <= 0) return;
    setBusyStudent(s.studentId);
    try {
      await record.mutateAsync({ itemId: item.id, body: { studentId: s.studentId, amount, paidAt: today, method: 'tien_mat', exempt: false, note: '' } });
      toast.success(`Đã ghi nhận ${formatVND(amount)}`, { description: `${s.studentName} – ${item.name}` });
    } catch (e) {
      toast.error('Không ghi nhận được', { description: errorMessage(e) });
    } finally {
      setBusyStudent(null);
    }
  };

  const exempt = async (s: StudentStatusRow) => {
    setBusyStudent(s.studentId);
    try {
      await record.mutateAsync({ itemId: item.id, body: { studentId: s.studentId, amount: 0, paidAt: today, method: 'khac', exempt: true, note: '' } });
      toast.success('Đã ghi nhận miễn', { description: `${s.studentName} – ${item.name}` });
    } catch (e) {
      toast.error('Không ghi nhận được', { description: errorMessage(e) });
    } finally {
      setBusyStudent(null);
    }
  };

  const recordBulk = async () => {
    if (selectedIds.length === 0 || !bulkDate) return;
    try {
      for (let i = 0; i < selectedIds.length; i += BULK_CHUNK) {
        await bulk.mutateAsync({
          itemId: item.id,
          body: { studentIds: selectedIds.slice(i, i + BULK_CHUNK), amount: item.amount, paidAt: bulkDate, method: 'tien_mat', exempt: false, note: '' },
        });
      }
      toast.success(`Đã ghi nhận nộp đủ cho ${selectedIds.length} học sinh`, { description: `${item.name} · ${formatVND(item.amount)}/HS` });
      setSelected(new Set());
    } catch (e) {
      toast.error('Không ghi nhận được', { description: errorMessage(e) });
    }
  };

  const modalRow = modalStudent !== null ? data.students.find((s) => s.studentId === modalStudent) : undefined;

  return (
    <Card flush>
      <CardHeader
        divider
        icon={<Users />}
        title={item.name}
        description={
          <>
            {FUND_ITEM_KIND_LABEL[item.kind]} · {formatVND(item.amount)}/học sinh
            {item.dueDate && ` · hạn ${formatDate(item.dueDate)}`}
            {!item.isActive && ' · ngừng hoạt động'}
          </>
        }
      />

      {/* Thanh tổng */}
      <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-sm md:grid-cols-4 md:px-5">
        <div>
          <p className="text-xs text-fg-muted">Dự kiến</p>
          <p className="font-semibold tabular-nums">{formatVND(data.expectedTotal)}</p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">Đã thu</p>
          <p className="font-semibold tabular-nums">{formatVND(data.collected)}</p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">Còn thiếu</p>
          <p className={cn('font-semibold tabular-nums', remainingTotal > 0 && 'text-danger-700 dark:text-danger-200')}>{formatVND(remainingTotal)}</p>
        </div>
        <div>
          <p className="text-xs text-fg-muted">
            Đủ {data.paidCount} · thiếu {data.partialCount} · chưa {data.unpaidCount} · miễn {data.exemptCount}
          </p>
          <ProgressBar value={data.collected} total={data.expectedTotal} className="mt-1" />
        </div>
      </div>

      {/* Bộ lọc + hàng loạt */}
      <div className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3 md:px-5">
        <SearchInput value={search} onValueChange={setSearch} placeholder="Tìm học sinh (không dấu)…" className="w-full sm:w-60" />
        <Select
          aria-label="Lọc trạng thái"
          options={STATUS_FILTER_OPTIONS}
          placeholder="Mọi trạng thái"
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v)}
          className="w-52"
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="w-40">
            <DateInput aria-label="Ngày nộp (hàng loạt)" title="Ngày nộp khi ghi nhận hàng loạt" value={bulkDate} max={today} onValueChange={(v) => setBulkDate(v ?? today)} />
          </div>
          <Button leftIcon={<BadgeCheck />} disabled={selectedIds.length === 0 || !bulkDate} loading={bulk.isPending} onClick={() => void recordBulk()}>
            Ghi nhận nộp đủ cho {selectedIds.length} học sinh
          </Button>
        </div>
      </div>

      {data.students.length === 0 ? (
        <EmptyState size="sm" title="Lớp chưa có học sinh đang học" />
      ) : rows.length === 0 ? (
        <EmptyState size="sm" title="Không có học sinh khớp bộ lọc" />
      ) : (
        <Table bare dense wrapperClassName="max-h-[70vh]">
          <caption className="sr-only">Trạng thái nộp tiền – {item.name}</caption>
          <Thead>
            <tr>
              <Th className="w-8">
                <Checkbox
                  aria-label="Chọn mọi học sinh chưa nộp"
                  checked={allSelected}
                  indeterminate={!allSelected && someSelected}
                  disabled={selectable.length === 0}
                  onCheckedChange={(on) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      for (const r of selectable) {
                        if (on) next.add(r.studentId);
                        else next.delete(r.studentId);
                      }
                      return next;
                    })
                  }
                />
              </Th>
              <Th numeric className="w-10">
                STT
              </Th>
              <Th>Họ tên</Th>
              <Th numeric>Phải nộp</Th>
              <Th numeric>Đã nộp</Th>
              <Th>Trạng thái</Th>
              <Th>Lần nộp</Th>
              <Th align="right">Thao tác</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.map((s) => {
              const remaining = remainingOf(s);
              const busy = busyStudent === s.studentId;
              return (
                <Tr key={s.studentId} selected={selected.has(s.studentId)}>
                  <Td>
                    <Checkbox
                      aria-label={`Chọn ${s.studentName}`}
                      checked={selected.has(s.studentId)}
                      disabled={s.status !== 'chua'}
                      title={s.status !== 'chua' ? 'Chỉ chọn được học sinh chưa nộp' : undefined}
                      onCheckedChange={(on) => toggle(s.studentId, on)}
                    />
                  </Td>
                  <Td numeric muted>
                    {s.stt}
                  </Td>
                  <Td nowrap className="font-medium">
                    {s.studentName}
                  </Td>
                  <Td numeric nowrap>
                    {s.status === 'mien' ? '—' : formatVND(s.amountDue)}
                  </Td>
                  <Td numeric nowrap>
                    {formatVND(s.paid)}
                    {remaining > 0 && s.paid > 0 && <span className="block text-xs text-danger-700 dark:text-danger-200">thiếu {formatVND(remaining)}</span>}
                  </Td>
                  <Td>
                    <FundStatusBadge status={s.status} />
                  </Td>
                  <Td>
                    <PaymentList payments={s.payments} onDelete={(p) => deleter.request(p, s.studentName)} deletingId={deleter.deletingId} />
                  </Td>
                  <Td align="right" nowrap>
                    <div className="flex items-center justify-end gap-1">
                      {remaining > 0 && (
                        <Button size="xs" variant="outline" loading={busy} onClick={() => void payFull(s)} title={`Ghi nhận ${formatVND(remaining)}, hôm nay, tiền mặt`}>
                          Nộp đủ
                        </Button>
                      )}
                      <Button size="xs" variant="ghost" leftIcon={<HandCoins />} onClick={() => setModalStudent(s.studentId)}>
                        Nộp một phần…
                      </Button>
                      {s.status === 'chua' && (
                        <Button size="xs" variant="ghost" leftIcon={<CircleSlash />} disabled={busy} onClick={() => void exempt(s)} title="Miễn khoản này cho học sinh">
                          Miễn
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </Tbody>
        </Table>
      )}

      {modalRow && (
        <PaymentModal
          target={{ item, studentId: modalRow.studentId, studentName: modalRow.studentName, status: modalRow }}
          onClose={() => setModalStudent(null)}
          onDeletePayment={(p) => deleter.request(p, modalRow.studentName)}
          deletingId={deleter.deletingId}
        />
      )}
      {deleter.dialog}
    </Card>
  );
}
