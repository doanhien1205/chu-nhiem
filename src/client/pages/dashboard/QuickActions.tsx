import type { ReactNode } from 'react';
import { CalendarCheck, ClipboardList, MessageCircle, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';

interface Action {
  to: string;
  label: string;
  description: string;
  icon: ReactNode;
}

const ACTIONS: Action[] = [
  { to: '/diem', label: 'Nhập điểm', description: 'ĐĐGtx, giữa kì, cuối kì', icon: <ClipboardList /> },
  { to: '/chuyen-can', label: 'Điểm danh hôm nay', description: 'Buổi sáng / chiều', icon: <CalendarCheck /> },
  { to: '/vi-pham', label: 'Ghi vi phạm', description: 'Nội quy, biện pháp kỷ luật', icon: <ShieldAlert /> },
  { to: '/tin-nhan', label: 'Gửi tin nhắn', description: 'Zalo phụ huynh', icon: <MessageCircle /> },
];

/** Lối tắt tới các thao tác hằng ngày của GVCN */
export function QuickActions() {
  return (
    <nav aria-label="Lối tắt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {ACTIONS.map((a) => (
        <Link
          key={a.to}
          to={a.to}
          className="group flex items-center gap-3 rounded-lg border border-border bg-surface p-3 no-underline shadow-card transition-colors hover:border-brand-300 hover:bg-brand-50/40 hover:no-underline focus-visible:outline-2 focus-visible:outline-brand-600 dark:hover:bg-brand-950/40"
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white [&>svg]:size-5" aria-hidden="true">
            {a.icon}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-fg">{a.label}</span>
            <span className="block truncate text-xs text-fg-muted">{a.description}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
