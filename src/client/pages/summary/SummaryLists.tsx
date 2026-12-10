import { useMemo, type ReactNode } from 'react';
import { Award, Copy, HeartHandshake, RotateCcw } from 'lucide-react';
import { Link } from 'react-router';
import type { ClassSummary } from '../../../shared/types';
import { PERIOD_LABEL } from '../../../shared/labels';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { useToast } from '../../components/ui/Toast';
import { attentionList, copyText, listToText, promotionActionList, rewardList, type NamedListItem } from './summaryUtils';

function ListCard({
  title,
  icon,
  description,
  items,
  emptyText,
  copyTitle,
}: {
  title: string;
  icon: ReactNode;
  description?: ReactNode;
  items: NamedListItem[];
  emptyText: string;
  copyTitle: string;
}) {
  const toast = useToast();
  const onCopy = async () => {
    const ok = await copyText(listToText(copyTitle, items));
    if (ok) toast.success(`Đã sao chép ${items.length} học sinh`, { description: 'Dán vào Zalo, Word hoặc Excel.' });
    else toast.error('Không sao chép được', { description: 'Trình duyệt chặn truy cập bộ nhớ tạm.' });
  };
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            {title}
            <span className="rounded-full bg-surface-muted px-2 text-xs font-semibold text-fg-muted tabular-nums">{items.length}</span>
          </span>
        }
        description={description}
        icon={icon}
        actions={
          <Button variant="secondary" size="xs" leftIcon={<Copy />} onClick={() => void onCopy()} disabled={items.length === 0} data-print-hide>
            Sao chép
          </Button>
        }
      />
      {items.length === 0 ? (
        <p className="py-4 text-center text-sm text-fg-muted">{emptyText}</p>
      ) : (
        <ol className="max-h-72 divide-y divide-border overflow-y-auto text-sm scrollbar-thin">
          {items.map((it, i) => (
            <li key={it.studentId} className="flex gap-2 py-1.5">
              <span className="w-6 shrink-0 text-right text-fg-subtle tabular-nums">{i + 1}.</span>
              <div className="min-w-0">
                <Link to={`/hoc-sinh/${it.studentId}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
                  {it.name}
                </Link>
                {it.detail && <p className="text-xs text-fg-muted">{it.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function SummaryLists({ summary, absenceThreshold }: { summary: ClassSummary; absenceThreshold: number }) {
  const isYear = summary.period === 'year';
  const rewards = useMemo(() => (isYear ? rewardList(summary.rows) : []), [summary.rows, isYear]);
  const actions = useMemo(() => (isYear ? promotionActionList(summary.rows) : []), [summary.rows, isYear]);
  const attention = useMemo(() => attentionList(summary.rows, absenceThreshold), [summary.rows, absenceThreshold]);
  const cls = `Lớp ${summary.classInfo.name} – ${PERIOD_LABEL[summary.period]} – Năm học ${summary.classInfo.schoolYear}`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {isYear && (
        <ListCard
          title="Khen thưởng"
          icon={<Award />}
          description="Học sinh Xuất sắc / Giỏi theo TT22 Điều 15."
          items={rewards}
          emptyText="Chưa có học sinh đủ điều kiện khen thưởng."
          copyTitle={`DANH SÁCH KHEN THƯỞNG – ${cls}`}
        />
      )}
      {isYear && (
        <ListCard
          title="Kiểm tra lại / rèn luyện hè / không lên lớp"
          icon={<RotateCcw />}
          description="Theo TT22 Điều 12–14; môn kiểm tra lại là môn có ĐTBmcn dưới 5,0 hoặc CĐ."
          items={actions}
          emptyText="Tất cả học sinh đủ điều kiện lên lớp."
          copyTitle={`DANH SÁCH KIỂM TRA LẠI / RÈN LUYỆN HÈ / KHÔNG LÊN LỚP – ${cls}`}
        />
      )}
      <ListCard
        title="Học sinh cần quan tâm"
        icon={<HeartHandshake />}
        description={`Học tập Chưa đạt, Đạt nhờ điều chỉnh, rèn luyện Chưa đạt hoặc nghỉ từ ${absenceThreshold} buổi.`}
        items={attention}
        emptyText="Không có học sinh nào cần lưu ý đặc biệt."
        copyTitle={`HỌC SINH CẦN QUAN TÂM – ${cls}`}
      />
    </div>
  );
}
