import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ClipboardCopy, Grid3x3, MessageCircle } from 'lucide-react';
import type { FundItem, FundStudentRow } from '../../../shared/types';
import { formatVND } from '../../../shared/labels';
import { useFundItems, useFundStudents } from '../../api/hooks';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchInput } from '../../components/ui/SearchInput';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Tfoot, Th, Thead, Tr } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDate, matchesSearch } from '../../lib/format';
import { useCurrentClass } from '../../providers/ClassContext';
import { copyText, formatMoneyPlain, FundStatusBadge, messageLink } from './common';
import { PaymentModal, remainingOf, usePaymentDeleter } from './PaymentModal';

interface MatrixRow extends FundStudentRow {
  stt: number;
  /** Tổng còn thiếu (không tính khoản miễn, không âm) */
  owed: number;
}

/** Danh sách khoản còn thiếu của một học sinh: "Quỹ lớp HK1 (còn 150.000 ₫)" */
function owedItems(row: FundStudentRow, items: FundItem[]): Array<{ item: FundItem; remaining: number }> {
  return items
    .map((item) => {
      const st = row.items[String(item.id)];
      return { item, remaining: st ? remainingOf(st) : 0 };
    })
    .filter((x) => x.remaining > 0);
}

function reminderText(row: FundStudentRow, items: FundItem[], className: string): string {
  const parts = owedItems(row, items).map(
    ({ item, remaining }) => `${item.name}: còn ${formatVND(remaining)}${item.dueDate ? ` (hạn ${formatDate(item.dueDate)})` : ''}`,
  );
  return `Nhắc nộp: em ${row.studentName} (lớp ${className}) còn thiếu ${parts.join('; ')}. Kính mong phụ huynh hoàn thành giúp. Trân trọng cảm ơn!`;
}

/** Tab "Theo học sinh": ma trận học sinh × khoản thu đang hoạt động, ghi nhận nhanh, nhắc nộp qua Zalo. */
export function StudentsTab() {
  const { classId, classInfo } = useCurrentClass();
  const toast = useToast();
  const matrix = useFundStudents(classId);
  const itemsQuery = useFundItems(classId, false);
  const deleter = usePaymentDeleter();
  const [onlyOwing, setOnlyOwing] = useState(false);
  const [search, setSearch] = useState('');
  const [cell, setCell] = useState<{ studentId: number; itemId: number } | null>(null);

  const items = useMemo(() => {
    const list = itemsQuery.data ?? [];
    // chỉ các khoản có trong ma trận (đang hoạt động)
    const ids = new Set(Object.keys(matrix.data?.[0]?.items ?? {}));
    return ids.size > 0 ? list.filter((i) => ids.has(String(i.id))) : list;
  }, [itemsQuery.data, matrix.data]);

  const allRows = useMemo<MatrixRow[]>(
    () =>
      (matrix.data ?? []).map((r, i) => ({
        ...r,
        stt: i + 1,
        owed: Object.values(r.items).reduce((s, st) => s + remainingOf(st), 0),
      })),
    [matrix.data],
  );
  const rows = allRows.filter((r) => (!onlyOwing || r.owed > 0) && matchesSearch(`${r.studentName} ${r.studentCode}`, search));
  const owing = allRows.filter((r) => r.owed > 0);

  const totals = useMemo(
    () => ({
      due: rows.reduce((s, r) => s + r.totalDue, 0),
      paid: rows.reduce((s, r) => s + r.totalPaid, 0),
      owed: rows.reduce((s, r) => s + r.owed, 0),
    }),
    [rows],
  );

  const copyOwingList = async () => {
    if (owing.length === 0) return;
    const lines = [
      `DANH SÁCH CÒN THIẾU – LỚP ${classInfo.name}`,
      ...owing.map((r, i) => `${i + 1}. ${r.studentName}: ${owedItems(r, items).map(({ item, remaining }) => `${item.name} ${formatVND(remaining)}`).join('; ')} – tổng ${formatVND(r.owed)}`),
    ];
    if (await copyText(lines.join('\n'))) toast.success(`Đã sao chép danh sách ${owing.length} học sinh còn thiếu`);
    else toast.error('Trình duyệt không cho phép sao chép');
  };

  const pending = matrix.isPending || itemsQuery.isPending;
  const error = matrix.error ?? itemsQuery.error;

  const cellRow = cell ? allRows.find((r) => r.studentId === cell.studentId) : undefined;
  const cellItem = cell ? items.find((i) => i.id === cell.itemId) : undefined;
  const cellStatus = cellRow && cellItem ? cellRow.items[String(cellItem.id)] : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onValueChange={setSearch} placeholder="Tìm học sinh (không dấu)…" className="w-full sm:w-64" />
        <Checkbox label={`Chỉ học sinh còn thiếu (${owing.length})`} checked={onlyOwing} onCheckedChange={setOnlyOwing} />
        <Button variant="secondary" className="ml-auto" leftIcon={<ClipboardCopy />} disabled={owing.length === 0} onClick={() => void copyOwingList()}>
          Sao chép danh sách còn thiếu
        </Button>
      </div>

      <Card flush>
        <CardHeader
          divider
          icon={<Grid3x3 />}
          title="Nộp tiền theo học sinh"
          description="Mỗi ô: đã nộp / mức phải nộp. Bấm ô để ghi nhận nhanh. Chỉ các khoản thu đang hoạt động."
        />
        {error ? (
          <div className="p-4">
            <ErrorState
              error={error}
              onRetry={() => {
                void matrix.refetch();
                void itemsQuery.refetch();
              }}
              retrying={matrix.isFetching || itemsQuery.isFetching}
            />
          </div>
        ) : pending ? (
          <div className="p-4">
            <SkeletonTable rows={8} cols={6} />
          </div>
        ) : allRows.length === 0 ? (
          <EmptyState size="sm" title="Lớp chưa có học sinh đang học" />
        ) : items.length === 0 ? (
          <EmptyState size="sm" title="Chưa có khoản thu đang hoạt động" description="Tạo khoản thu ở tab “Khoản thu” để theo dõi nộp tiền." />
        ) : rows.length === 0 ? (
          <EmptyState size="sm" title={onlyOwing ? 'Không còn học sinh nào thiếu' : 'Không có học sinh khớp tìm kiếm'} />
        ) : (
          <Table bare dense wrapperClassName="max-h-[72vh]">
            <caption className="sr-only">Ma trận nộp tiền học sinh × khoản thu</caption>
            <Thead>
              <tr>
                <Th numeric className="w-10">
                  STT
                </Th>
                <Th className="hidden md:table-cell">Mã</Th>
                <Th className="sticky left-0 z-20">Họ tên</Th>
                {items.map((it) => (
                  <Th key={it.id} align="center" className="min-w-32 normal-case" title={`${it.name} – ${formatVND(it.amount)}`}>
                    <span className="block max-w-40 truncate">{it.name}</span>
                    <span className="block text-[11px] font-normal text-fg-subtle">{formatVND(it.amount)}</span>
                  </Th>
                ))}
                <Th numeric>Tổng phải nộp</Th>
                <Th numeric>Tổng đã nộp</Th>
                <Th numeric>Còn thiếu</Th>
                <Th align="right">
                  <span className="sr-only">Nhắc nộp</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {rows.map((r) => (
                <Tr key={r.studentId}>
                  <Td numeric muted>
                    {r.stt}
                  </Td>
                  <Td muted className="hidden md:table-cell">
                    {r.studentCode}
                  </Td>
                  <Td nowrap className="sticky left-0 z-[1] bg-surface font-medium">
                    {r.studentName}
                  </Td>
                  {items.map((it) => {
                    const st = r.items[String(it.id)];
                    if (!st) return <Td key={it.id} align="center" muted>—</Td>;
                    return (
                      <Td key={it.id} align="center">
                        <button
                          type="button"
                          onClick={() => setCell({ studentId: r.studentId, itemId: it.id })}
                          className={cn(
                            'inline-flex w-full flex-col items-center gap-0.5 rounded-md px-1.5 py-1 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand-600',
                          )}
                          aria-label={`${r.studentName} – ${it.name}: ${formatVND(st.paid)} / ${formatVND(st.amountDue)}. Ghi nhận nộp tiền`}
                        >
                          <span className="text-xs whitespace-nowrap tabular-nums">
                            {st.status === 'mien' ? 'Miễn' : `${formatMoneyPlain(st.paid)} / ${formatMoneyPlain(st.amountDue)}`}
                          </span>
                          <FundStatusBadge status={st.status} short size="sm" />
                        </button>
                      </Td>
                    );
                  })}
                  <Td numeric nowrap>
                    {formatVND(r.totalDue)}
                  </Td>
                  <Td numeric nowrap>
                    {formatVND(r.totalPaid)}
                  </Td>
                  <Td numeric nowrap className={cn(r.owed > 0 ? 'font-semibold text-danger-700 dark:text-danger-200' : 'text-fg-subtle')}>
                    {r.owed > 0 ? formatVND(r.owed) : '—'}
                  </Td>
                  <Td align="right" nowrap>
                    {r.owed > 0 && (
                      <Link
                        to={messageLink(reminderText(r, items, classInfo.name), { studentId: r.studentId })}
                        className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-brand-700 no-underline hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950"
                        title="Mở trang Tin nhắn với nội dung nhắc nộp cho phụ huynh"
                      >
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        Nhắc nộp qua Zalo
                      </Link>
                    )}
                  </Td>
                </Tr>
              ))}
            </Tbody>
            <Tfoot>
              <Tr>
                <Td colSpan={3 + items.length} className="text-right">
                  Tổng ({rows.length} học sinh)
                </Td>
                <Td numeric nowrap>
                  {formatVND(totals.due)}
                </Td>
                <Td numeric nowrap>
                  {formatVND(totals.paid)}
                </Td>
                <Td numeric nowrap className={cn(totals.owed > 0 && 'text-danger-700 dark:text-danger-200')}>
                  {formatVND(totals.owed)}
                </Td>
                <Td />
              </Tr>
            </Tfoot>
          </Table>
        )}
      </Card>

      {cellRow && cellItem && cellStatus && (
        <PaymentModal
          target={{ item: cellItem, studentId: cellRow.studentId, studentName: cellRow.studentName, status: cellStatus }}
          onClose={() => setCell(null)}
          onDeletePayment={(p) => deleter.request(p, cellRow.studentName)}
          deletingId={deleter.deletingId}
        />
      )}
      {deleter.dialog}
    </div>
  );
}
