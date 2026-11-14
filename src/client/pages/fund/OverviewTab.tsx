import { useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, FileSpreadsheet, ListChecks, Megaphone, Wallet } from 'lucide-react';
import type { FundSummary, FundTransaction } from '../../../shared/types';
import { FUND_ITEM_KIND_LABEL, FUND_TX_TYPE_LABEL, formatVND } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { useFundSummary } from '../../api/hooks';
import { downloadBlob, errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader, StatCard } from '../../components/ui/Card';
import { SkeletonCard, SkeletonTable } from '../../components/ui/Skeleton';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { categoryLabel, ProgressBar, TransparencyNote } from './common';
import { CategoryChart, MonthlyChart } from './FundCharts';
import { PublicStatementModal } from './PublicStatementModal';

type ItemSummary = FundSummary['items'][number];

export function TxTypeBadge({ type }: { type: FundTransaction['type'] }) {
  return (
    <Badge tone={type === 'thu' ? 'brand' : 'warning'} icon={type === 'thu' ? <ArrowDownCircle /> : <ArrowUpCircle />}>
      {FUND_TX_TYPE_LABEL[type]}
    </Badge>
  );
}

export function OverviewTab({ onOpenItem }: { onOpenItem: (itemId: number) => void }) {
  const { classId, classInfo } = useCurrentClass();
  const toast = useToast();
  const query = useFundSummary(classId);
  const [exporting, setExporting] = useState(false);
  const [publicOpen, setPublicOpen] = useState(false);

  const exportExcel = async () => {
    setExporting(true);
    try {
      const blob = await ep.exportFund(classId);
      downloadBlob(blob, `QuyLop_${classInfo.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}.xlsx`);
      toast.success('Đã xuất tệp Excel quỹ lớp');
    } catch (e) {
      toast.error('Không xuất được Excel', { description: errorMessage(e) });
    } finally {
      setExporting(false);
    }
  };

  const toolbar = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="secondary" leftIcon={<FileSpreadsheet />} loading={exporting} onClick={() => void exportExcel()}>
        Xuất Excel
      </Button>
      <Button leftIcon={<Megaphone />} onClick={() => setPublicOpen(true)}>
        Công khai quỹ
      </Button>
    </div>
  );

  const data = query.data;

  const itemColumns: Column<ItemSummary>[] = [
    {
      key: 'name',
      header: 'Khoản thu',
      cell: (r) => (
        <button type="button" className="text-left font-medium text-fg hover:text-brand-600 hover:underline" onClick={() => onOpenItem(r.item.id)}>
          {r.item.name}
        </button>
      ),
    },
    { key: 'kind', header: 'Loại', hideBelow: 'lg', cell: (r) => FUND_ITEM_KIND_LABEL[r.item.kind] },
    { key: 'amount', header: 'Mức/HS', numeric: true, nowrap: true, cell: (r) => formatVND(r.item.amount) },
    { key: 'due', header: 'Hạn nộp', nowrap: true, hideBelow: 'md', cell: (r) => (r.item.dueDate ? formatDate(r.item.dueDate) : '—') },
    { key: 'expected', header: 'Dự kiến', numeric: true, nowrap: true, hideBelow: 'md', cell: (r) => formatVND(r.expectedTotal) },
    { key: 'collected', header: 'Đã thu', numeric: true, nowrap: true, cell: (r) => formatVND(r.collected) },
    { key: 'progress', header: 'Tiến độ', cell: (r) => <ProgressBar value={r.collected} total={r.expectedTotal} /> },
    {
      key: 'counts',
      header: 'Đủ / thiếu / chưa / miễn',
      nowrap: true,
      cell: (r) => (
        <span className="tabular-nums text-sm">
          <span className="font-semibold text-success-700 dark:text-success-200" title="Đã nộp đủ">
            {r.paidCount}
          </span>
          {' / '}
          <span className={cn(r.partialCount > 0 && 'font-semibold text-warning-700 dark:text-warning-100')} title="Nộp thiếu">
            {r.partialCount}
          </span>
          {' / '}
          <span className={cn(r.unpaidCount > 0 && 'font-semibold text-danger-700 dark:text-danger-200')} title="Chưa nộp">
            {r.unpaidCount}
          </span>
          {' / '}
          <span className="text-fg-muted" title="Miễn">
            {r.exemptCount}
          </span>
        </span>
      ),
    },
  ];

  const txColumns: Column<FundTransaction>[] = [
    { key: 'date', header: 'Ngày', nowrap: true, cell: (r) => formatDate(r.date) },
    { key: 'type', header: 'Loại', cell: (r) => <TxTypeBadge type={r.type} /> },
    { key: 'category', header: 'Danh mục', hideBelow: 'md', cell: (r) => categoryLabel(r.category) },
    { key: 'description', header: 'Nội dung', cell: (r) => <span className="line-clamp-2">{r.description || '—'}</span> },
    {
      key: 'amount',
      header: 'Số tiền',
      numeric: true,
      nowrap: true,
      cell: (r) => (
        <span className={cn('font-medium', r.type === 'chi' && 'text-warning-800 dark:text-warning-100')}>
          {r.type === 'chi' ? '−' : '+'}
          {formatVND(r.amount)}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {toolbar}
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : !data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <SkeletonTable rows={4} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 shadow-card sm:col-span-2 xl:col-span-1">
              <span
                className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 [&>svg]:size-6"
                aria-hidden="true"
              >
                <Wallet />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium tracking-wide text-fg-muted uppercase">Số dư hiện tại</p>
                <p className={cn('text-3xl font-semibold leading-tight', data.balance < 0 && 'text-danger-600')}>{formatVND(data.balance)}</p>
                <p className="mt-0.5 text-xs text-fg-subtle">= Tổng thu − tổng chi</p>
              </div>
            </div>
            <StatCard label="Tổng thu" value={formatVND(data.totalThu)} icon={<ArrowDownCircle />} tone="brand" />
            <StatCard label="Tổng chi" value={formatVND(data.totalChi)} icon={<ArrowUpCircle />} tone="warning" />
            <StatCard
              label="Khoản thu đang hoạt động"
              value={data.items.length}
              icon={<ListChecks />}
              tone="info"
              hint={
                data.items.length > 0
                  ? `Còn thiếu ${formatVND(Math.max(0, data.items.reduce((s, i) => s + i.expectedTotal - i.collected, 0)))}`
                  : 'Chưa có khoản thu'
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <MonthlyChart byMonth={data.byMonth} />
            <CategoryChart byCategory={data.byCategory} />
          </div>

          <Card flush>
            <CardHeader divider icon={<ListChecks />} title="Khoản thu đang hoạt động" description="Bấm tên khoản để xem và ghi nhận nộp tiền." />
            <DataTable
              bare
              columns={itemColumns}
              rows={data.items}
              rowKey={(r) => r.item.id}
              emptyTitle="Chưa có khoản thu nào đang hoạt động"
              emptyDescription="Tạo khoản thu ở tab “Khoản thu” (quỹ lớp, bảo hiểm, đồng phục…)."
              caption="Khoản thu đang hoạt động"
            />
          </Card>

          <Card flush>
            <CardHeader divider icon={<Wallet />} title="10 giao dịch gần nhất" />
            <DataTable
              bare
              columns={txColumns}
              rows={data.recentTransactions}
              rowKey={(r) => r.id}
              emptyTitle="Chưa có giao dịch"
              emptyDescription="Ghi nhận nộp tiền hoặc ghi thu/chi trong Sổ quỹ."
              caption="Giao dịch gần nhất"
            />
          </Card>
        </>
      )}

      <Callout tone="info" title="Minh bạch quỹ lớp">
        <TransparencyNote />
      </Callout>

      <PublicStatementModal open={publicOpen} onClose={() => setPublicOpen(false)} />
    </div>
  );
}
