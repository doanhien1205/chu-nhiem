import { useState } from 'react';
import { ChevronDown, Pin } from 'lucide-react';
import type { Announcement } from '../../../shared/types';
import { Badge } from '../../components/ui/Badge';
import { formatDate } from '../../lib/format';
import { cn } from '../../lib/cn';

export interface AnnouncementItemProps {
  announcement: Announcement;
  /** Mở sẵn nội dung */
  defaultOpen?: boolean;
  className?: string;
}

/** Một thông báo của lớp: tiêu đề + ngày; bấm để mở rộng nội dung (giữ xuống dòng). */
export function AnnouncementItem({ announcement: a, defaultOpen, className }: AnnouncementItemProps) {
  const [open, setOpen] = useState(!!defaultOpen);
  const panelId = `ann-${a.id}`;
  const hasBody = a.body.trim().length > 0;
  return (
    <article className={cn('py-1', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        disabled={!hasBody}
        className="flex w-full items-start gap-3 rounded-md py-2.5 text-left disabled:cursor-default"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            {a.pinned && (
              <Badge tone="brand" size="sm" icon={<Pin />}>
                Ghim
              </Badge>
            )}
            <span className="text-xs text-fg-subtle tabular-nums">{formatDate(a.publishAt)}</span>
          </span>
          <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-fg">{a.title}</span>
          {!open && hasBody && <span className="mt-0.5 line-clamp-2 block text-sm text-fg-muted">{a.body}</span>}
        </span>
        {hasBody && (
          <ChevronDown className={cn('mt-1 size-5 shrink-0 text-fg-subtle transition-transform', open && 'rotate-180')} aria-hidden="true" />
        )}
      </button>
      {open && hasBody && (
        <div id={panelId} className="pb-3 text-[15px] leading-relaxed whitespace-pre-line text-fg">
          {a.body}
          {a.expiresAt && <p className="mt-2 text-xs text-fg-subtle">Hiển thị đến {formatDate(a.expiresAt)}</p>}
        </div>
      )}
    </article>
  );
}
