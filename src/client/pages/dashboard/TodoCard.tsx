import { ArrowRight, CircleAlert, CircleCheck, Info, ListChecks, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import type { ClassInfo, Dashboard, Semester } from '../../../shared/types';
import { diffDays, formatDateVN } from '../../../shared/dates';
import { Card, CardHeader } from '../../components/ui/Card';
import { cn } from '../../lib/cn';

export type TodoTone = 'danger' | 'warning' | 'info';

export interface TodoItem {
  id: string;
  text: string;
  to?: string;
  tone: TodoTone;
}

export interface BuildTodosInput {
  dashboard: Dashboard;
  classInfo: ClassInfo;
  today: string;
  semester: Semester;
  /** số học sinh có ĐTB môn dưới 5 (từ cảnh báo low_avg_*); null khi chưa tải */
  lowAvgStudents: number | null;
}

/** Sinh "việc nên làm" từ số liệu tổng quan + mốc học kì của lớp */
export function buildTodos({ dashboard, classInfo, today, semester, lowAvgStudents }: BuildTodosInput): TodoItem[] {
  const out: TodoItem[] = [];

  if (dashboard.alerts.danger > 0) {
    out.push({ id: 'danger', tone: 'danger', to: '/canh-bao', text: `Có ${dashboard.alerts.danger} cảnh báo nguy cơ cao chưa xử lý` });
  }
  if (lowAvgStudents !== null && lowAvgStudents > 0) {
    out.push({ id: 'lowavg', tone: 'warning', to: '/canh-bao', text: `Có ${lowAvgStudents} học sinh có ĐTB môn dưới 5 – xem Cảnh báo` });
  }
  if (dashboard.pendingMessages > 0) {
    out.push({ id: 'messages', tone: 'warning', to: '/tin-nhan', text: `Có ${dashboard.pendingMessages} tin nhắn chờ gửi thủ công qua Zalo` });
  }
  const unnotified = dashboard.recentViolations.filter((v) => !v.parentNotifiedAt).length;
  if (unnotified > 0) {
    out.push({ id: 'unnotified', tone: 'warning', to: '/vi-pham', text: `${unnotified} vi phạm gần đây chưa thông báo phụ huynh` });
  }
  if (dashboard.absencesToday > 0) {
    out.push({ id: 'absent', tone: 'info', to: '/chuyen-can', text: `${dashboard.absencesToday} buổi vắng hôm nay – kiểm tra lý do, nhắn phụ huynh nếu không phép` });
  }

  // Mốc học kì
  const hkEnd = semester === 1 ? classInfo.hk1End : classInfo.hk2End;
  const hkLabel = semester === 1 ? 'HK I' : 'HK II';
  const remaining = diffDays(today, hkEnd);
  if (remaining > 0) {
    out.push({
      id: 'hkend',
      tone: remaining <= 14 ? 'warning' : 'info',
      to: remaining <= 21 ? '/ren-luyen' : undefined,
      text: `${hkLabel} kết thúc ngày ${formatDateVN(hkEnd)} – còn ${remaining} ngày${remaining <= 21 ? ' · hoàn thiện điểm và xếp mức rèn luyện' : ''}`,
    });
  } else if (remaining === 0) {
    out.push({ id: 'hkend', tone: 'warning', to: '/tong-hop', text: `Hôm nay là ngày kết thúc ${hkLabel} – lập bảng tổng hợp và phiếu liên lạc` });
  } else if (semester === 2) {
    out.push({ id: 'yearend', tone: 'info', to: '/tong-hop?period=year', text: `Năm học đã kết thúc ngày ${formatDateVN(hkEnd)} – xem tổng hợp cả năm, khen thưởng và xét lên lớp` });
  } else {
    out.push({ id: 'hk1done', tone: 'info', to: '/tong-hop?period=hk1', text: `HK I đã kết thúc ngày ${formatDateVN(hkEnd)} – in phiếu liên lạc học kì I` });
  }

  return out;
}

const toneIcon: Record<TodoTone, { icon: React.ReactNode; className: string }> = {
  danger: { icon: <CircleAlert />, className: 'text-danger-600' },
  warning: { icon: <TriangleAlert />, className: 'text-warning-600' },
  info: { icon: <Info />, className: 'text-info-600' },
};

export function TodoCard({ items }: { items: ReadonlyArray<TodoItem> }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Việc nên làm" icon={<ListChecks />} description="Gợi ý tự động từ số liệu của lớp." />
      {items.length === 0 ? (
        <p className="flex items-center justify-center gap-2 py-6 text-sm text-fg-muted">
          <CircleCheck className="size-4 text-success-600" aria-hidden="true" />
          Không có việc nào cần làm ngay.
        </p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {items.map((it) => {
            const t = toneIcon[it.tone];
            const body = (
              <>
                <span className={cn('mt-0.5 inline-flex shrink-0 [&>svg]:size-4', t.className)} aria-hidden="true">
                  {t.icon}
                </span>
                <span className="min-w-0 flex-1 text-fg">{it.text}</span>
                {it.to && <ArrowRight className="mt-0.5 size-4 shrink-0 text-fg-subtle group-hover:text-brand-600" aria-hidden="true" />}
              </>
            );
            return (
              <li key={it.id}>
                {it.to ? (
                  <Link to={it.to} className="group flex items-start gap-2.5 py-2 no-underline hover:no-underline">
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-start gap-2.5 py-2">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
