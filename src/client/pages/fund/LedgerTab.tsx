import { useMemo, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, BookOpen, Link2, Pencil, Trash2 } from 'lucide-react';
import type { FundTransaction, FundTransactionType } from '../../../shared/types';
import { FUND_TX_TYPE_LABEL, formatVND } from '../../../shared/labels';
import { useDeleteTransaction, useFundTransactions, useStudents } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DateInput } from '../../components/ui/DateInput';
import { Select, type SelectOption } from '../../components/ui/Select';
import { DataTable, Td, Tr, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { categoryLabel, categoryOptions } from './common';
import { TxTypeBadge } from './OverviewTab';
import { TransactionFormModal } from './TransactionFormModal';

const TYPE_OPTIONS: ReadonlyArray<SelectOption<FundTransactionType>> = [
  { value: 'thu', label: FUND_TX_TYPE_LABEL.thu },
  { value: 'chi', label: FUND_TX_TYPE_LABEL.chi },
];

interface LedgerRow extends FundTransaction {
  /** Số dư luỹ kế sau giao dịch (tính trên toàn sổ, ngày tăng dần) */
  running: number;
  studentName: string | null;
}

/** Tab "Sổ quỹ": thu/chi theo bộ lọc, số dư luỹ kế, ghi thu/chi, sửa/xoá giao dịch nhập tay. */
export function LedgerTab() {
  const { classId, classInfo, today } = useCurrentClass();
  const toast = useToast();
  const [from, setFrom] = useState<string | null>(classInfo.hk1Start);
  const [to, setTo] = useState<string | null>(today);
  const [type, setType] = useState<FundTransactionType | ''>('');
  const [category, setCategory] = useState('');
  const [modal, setModal] = useState<{ tx: FundTransaction | null; type: FundTransactionType } | null>(null);
  const [deleting, setDeleting] = useState<FundTransaction | null>(null);

  // Lấy toàn bộ sổ (không lọc) để số dư luỹ kế đúng cả khi lọc theo ngày/loại/danh mục
  const query = useFundTransactions(classId);
  const students = useStudents(classId) // không truyền status → mọi học sinh (máy chủ không nhận 'all');
  const del = useDeleteTransaction(classId);

  const nameById = useMemo(() => new Map((students.data ?? []).map((s) => [s.id, s.fullName])), [students.data]);

  const allRows = useMemo<LedgerRow[]>(() => {
    const asc = [...(query.data ?? [])].sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
    let bal = 0;
    const out = asc.map((t) => {
      bal += t.type === 'thu' ? t.amount : -t.amount;
      return { ...t, running: bal, studentName: t.studentId !== null ? (nameById.get(t.studentId) ?? `HS #${t.studentId}`) : null };
    });
    return out.reverse();
  }, [query.data, nameById]);

  const rows = useMemo(
    () =>
      allRows.filter(
        (t) => (!from || t.date >= from) && (!to || t.date <= to) && (type === '' || t.type === type) && (category === '' || t.category === category),
      ),
    [allRows, from, to, type, category],
  );
  const totalThu = rows.filter((r) => r.type === 'thu').reduce((s, r) => s + r.amount, 0);
  const totalChi = rows.filter((r) => r.type === 'chi').reduce((s, r) => s + r.amount, 0);
  const rangeInvalid = !!from && !!to && from > to;

  const catOpts = useMemo(() => categoryOptions(type), [type]);

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      toast.success('Đã xoá giao dịch');
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được', { description: errorMessage(e) });
    }
  };

  const columns: Column<LedgerRow>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (r) => formatDate(r.date) },
    { key: 'type', header: 'Loại', cell: (r) => <TxTypeBadge type={r.type} /> },
    { key: 'category', header: 'Danh mục', hideBelow: 'md', cell: (r) => <span className="text-sm">{categoryLabel(r.category)}</span> },
    {
      key: 'description',
      header: 'Nội dung',
      cell: (r) => (
        <div className="min-w-40">
          <p>{r.description || '—'}</p>
          {(r.studentName || r.receiptNote) && (
            <p className="text-xs text-fg-muted">
              {r.studentName && <span>HS: {r.studentName}</span>}
              {r.studentName && r.receiptNote && ' · '}
              {r.receiptNote && <span>Chứng từ: {r.receiptNote}</span>}
            </p>
          )}
        </div>
      ),
    },
    { key: 'thu', header: 'Thu', numeric: true, nowrap: true, cell: (r) => (r.type === 'thu' ? formatVND(r.amount) : '') },
    {
      key: 'chi',
      header: 'Chi',
      numeric: true,
      nowrap: true,
      cell: (r) => (r.type === 'chi' ? <span className="text-warning-800 dark:text-warning-100">{formatVND(r.amount)}</span> : ''),
    },
    {
      key: 'running',
      header: 'Số dư luỹ kế',
      numeric: true,
      nowrap: true,
      cell: (r) => <span className={cn('font-medium', r.running < 0 && 'text-danger-600')}>{formatVND(r.running)}</span>,
    },
    { key: 'createdBy', header: 'Người ghi', hideBelow: 'lg', nowrap: true, cell: (r) => <span className="text-sm text-fg-muted">{r.createdBy || '—'}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) =>
        r.paymentId !== null ? (
          <span className="inline-flex items-center gap-1 text-xs text-fg-subtle" title="Sửa/xoá ở bảng trạng thái của khoản thu tương ứng">
            <Link2 className="size-3.5" aria-hidden="true" />
            tự sinh từ nộp tiền
          </span>
        ) : (
          <div className="flex items-center justify-end gap-0.5">
            <Button size="icon-sm" variant="ghost" aria-label="Sửa giao dịch" title="Sửa" onClick={() => setModal({ tx: r, type: r.type })}>
              <Pencil />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label="Xoá giao dịch" title="Xoá" className="hover:text-danger-600" onClick={() => setDeleting(r)}>
              <Trash2 />
            </Button>
          </div>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Bộ lọc: một hàng phía trên bảng */}
      <div className="flex flex-wrap items-end gap-3">
        <DateInput label="Từ ngày" value={from} max={to ?? undefined} onValueChange={setFrom} className="w-40" />
        <DateInput label="Đến ngày" value={to} min={from ?? undefined} onValueChange={setTo} className="w-40" error={rangeInvalid ? 'Sau ngày bắt đầu' : undefined} />
        <Select
          label="Loại"
          options={TYPE_OPTIONS}
          placeholder="Thu và chi"
          value={type}
          onValueChange={(v) => {
            setType(v);
            if (v !== '' && category && !category.startsWith(`${v}_`) && category !== 'khac') setCategory('');
          }}
          className="w-36"
        />
        <Select label="Danh mục" options={catOpts} placeholder="Mọi danh mục" value={category} onValueChange={(v) => setCategory(v)} className="w-64" />
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" leftIcon={<ArrowDownCircle />} onClick={() => setModal({ tx: null, type: 'thu' })}>
            Ghi thu
          </Button>
          <Button leftIcon={<ArrowUpCircle />} onClick={() => setModal({ tx: null, type: 'chi' })}>
            Ghi chi
          </Button>
        </div>
      </div>

      <Card flush>
        <CardHeader
          divider
          icon={<BookOpen />}
          title="Sổ quỹ"
          description={
            query.data
              ? `${rows.length} giao dịch · thu ${formatVND(totalThu)} · chi ${formatVND(totalChi)} · chênh lệch ${formatVND(totalThu - totalChi)}`
              : 'Mới nhất ở trên; số dư luỹ kế tính trên toàn sổ theo thứ tự ngày.'
          }
        />
        {query.isError ? (
          <div className="p-4">
            <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
          </div>
        ) : (
          <DataTable
            bare
            dense
            wrapperClassName="max-h-[70vh]"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            loading={query.isPending}
            emptyTitle={allRows.length === 0 ? 'Sổ quỹ trống' : 'Không có giao dịch khớp bộ lọc'}
            emptyDescription={allRows.length === 0 ? 'Ghi nhận nộp tiền ở tab Khoản thu hoặc bấm “Ghi thu” / “Ghi chi”.' : 'Thử nới khoảng ngày hoặc bỏ lọc loại/danh mục.'}
            caption="Sổ quỹ thu chi"
            footer={
              rows.length > 0 ? (
                <Tr>
                  <Td colSpan={4} className="text-right">
                    Tổng theo bộ lọc
                  </Td>
                  <Td numeric nowrap>
                    {formatVND(totalThu)}
                  </Td>
                  <Td numeric nowrap>
                    {formatVND(totalChi)}
                  </Td>
                  <Td numeric nowrap className="text-fg-muted">
                    {formatVND(totalThu - totalChi)}
                  </Td>
                  <Td colSpan={2} />
                </Tr>
              ) : undefined
            }
          />
        )}
      </Card>

      {modal && <TransactionFormModal tx={modal.tx} initialType={modal.type} students={students.data ?? []} onClose={() => setModal(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá giao dịch này?"
        description={deleting ? `${formatDate(deleting.date)} – ${FUND_TX_TYPE_LABEL[deleting.type]} ${formatVND(deleting.amount)}: ${deleting.description || categoryLabel(deleting.category)}` : undefined}
        confirmLabel="Xoá"
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
