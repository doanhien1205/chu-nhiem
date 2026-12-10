/**
 * Kiểu, hằng và tiện ích dùng chung cho trang Sổ chủ nhiệm (/so-chu-nhiem).
 */
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { JournalKind, LeaveSource, LeaveStatus, LessonRating } from '../../../shared/types';
import { addDays, weekRange } from '../../../shared/dates';
import { JOURNAL_KIND_LABEL, LEAVE_STATUS_LABEL, LESSON_RATING_LABEL } from '../../../shared/labels';
import { useSettings } from '../../api/hooks';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DateInput } from '../../components/ui/DateInput';
import type { SelectOption } from '../../components/ui/Select';
import { cn } from '../../lib/cn';
import { formatDate, formatDayMonth } from '../../lib/format';

/** Các tab của trang Sổ chủ nhiệm (đồng bộ với tham số `?tab=`) */
export type JournalTab = 'week' | 'meetings' | 'announcements' | 'leave' | 'lessons' | 'organization' | 'contacts';
export const JOURNAL_TABS: readonly JournalTab[] = ['week', 'meetings', 'announcements', 'leave', 'lessons', 'organization', 'contacts'];

export function isJournalTab(v: string | null): v is JournalTab {
  return v !== null && (JOURNAL_TABS as readonly string[]).includes(v);
}

/** Chuyển lỗi zod thành map trường → thông báo (lỗi đầu tiên của mỗi trường) */
export function issuesToErrors<K extends string>(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const issue of issues) {
    const k = issue.path[0];
    if (typeof k === 'string' && !(k in out)) out[k as K] = issue.message;
  }
  return out;
}

/** Ngày bắt đầu tuần theo cài đặt thi đua (mặc định thứ Hai) */
export function useWeekStartsOn(): 0 | 1 {
  const settings = useSettings();
  return settings.data?.thiDua.weekStartsOn ?? 1;
}

/** Thứ trong tuần: 0 = CN … 6 = T7 (UTC-safe cho chuỗi YYYY-MM-DD). */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export const DAY_SHORT: readonly string[] = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Các ngày học (thứ Hai → thứ Bảy) trong tuần bắt đầu từ `from` (7 ngày), tăng dần. */
export function schoolDaysOfWeek(from: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    const dow = dayOfWeek(d);
    if (dow >= 1 && dow <= 6) out.push(d);
  }
  return out.sort();
}

/** "Tuần 03/11 – 09/11/2026" */
export function weekLabel(from: string, to: string): string {
  return `Tuần ${formatDayMonth(from)} – ${formatDate(to)}`;
}

export interface WeekPickerProps {
  /** Ngày bất kì trong tuần đang chọn */
  anchor: string;
  onChange: (date: string) => void;
  weekStartsOn: 0 | 1;
  today: string;
  /** Hiện ô chọn ngày để nhảy nhanh */
  withDateInput?: boolean;
  className?: string;
}

/** Chọn tuần: nút trước/sau, nhãn tuần, "Tuần này", tuỳ chọn ô ngày. */
export function WeekPicker({ anchor, onChange, weekStartsOn, today, withDateInput = true, className }: WeekPickerProps) {
  const { from, to } = weekRange(anchor, weekStartsOn);
  const thisWeek = weekRange(today, weekStartsOn);
  const isThisWeek = from === thisWeek.from;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Button size="icon-sm" variant="secondary" aria-label="Tuần trước" onClick={() => onChange(addDays(from, -7))}>
        <ChevronLeft />
      </Button>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
        <CalendarDays className="size-4 text-fg-muted" aria-hidden="true" />
        {weekLabel(from, to)}
        {isThisWeek && (
          <Badge tone="brand" size="sm">
            Tuần này
          </Badge>
        )}
      </span>
      <Button size="icon-sm" variant="secondary" aria-label="Tuần sau" onClick={() => onChange(addDays(from, 7))}>
        <ChevronRight />
      </Button>
      {!isThisWeek && (
        <Button size="sm" variant="ghost" onClick={() => onChange(today)}>
          Tuần này
        </Button>
      )}
      {withDateInput && (
        <DateInput size="sm" aria-label="Chọn ngày trong tuần" value={anchor} onValueChange={(v) => v && onChange(v)} className="w-40" />
      )}
    </div>
  );
}

// ---------- Nhật ký ----------
/** Các loại nhật ký ngoài "Nhật ký tuần" (tab Sinh hoạt & họp) */
export const MEETING_KINDS: readonly JournalKind[] = ['sinh_hoat_lop', 'hop_phu_huynh', 'su_kien', 'ghi_chu'];
export const MEETING_KIND_OPTIONS: ReadonlyArray<SelectOption<JournalKind>> = MEETING_KINDS.map((k) => ({ value: k, label: JOURNAL_KIND_LABEL[k] }));
export const JOURNAL_KIND_TONE: Record<JournalKind, BadgeTone> = {
  tuan: 'brand',
  sinh_hoat_lop: 'info',
  hop_phu_huynh: 'warning',
  su_kien: 'success',
  ghi_chu: 'neutral',
};

export function JournalKindBadge({ kind, size = 'sm' }: { kind: JournalKind; size?: 'sm' | 'md' }) {
  return (
    <Badge tone={JOURNAL_KIND_TONE[kind]} size={size}>
      {JOURNAL_KIND_LABEL[kind]}
    </Badge>
  );
}

// ---------- Xin phép ----------
export const LEAVE_STATUS_TONE: Record<LeaveStatus, BadgeTone> = { cho_duyet: 'warning', da_duyet: 'success', tu_choi: 'danger' };
export const LEAVE_STATUSES: readonly LeaveStatus[] = ['cho_duyet', 'da_duyet', 'tu_choi'];
export const LEAVE_SOURCE_LABEL: Record<LeaveSource, string> = { portal: 'Cổng phụ huynh', gvcn: 'GVCN ghi nhận' };

export function LeaveStatusBadge({ status, size = 'sm' }: { status: LeaveStatus; size?: 'sm' | 'md' }) {
  return (
    <Badge tone={LEAVE_STATUS_TONE[status]} size={size} dot>
      {LEAVE_STATUS_LABEL[status]}
    </Badge>
  );
}

// ---------- Sổ đầu bài ----------
export const LESSON_RATINGS: readonly LessonRating[] = ['tot', 'kha', 'trung_binh', 'yeu'];
export const LESSON_RATING_TONE: Record<LessonRating, BadgeTone> = { tot: 'success', kha: 'brand', trung_binh: 'warning', yeu: 'danger' };
export const LESSON_RATING_SHORT: Record<LessonRating, string> = { tot: 'Tốt', kha: 'Khá', trung_binh: 'TB', yeu: 'Yếu' };
/** Class nút xếp loại khi đang chọn */
export const LESSON_RATING_ACTIVE_CLASS: Record<LessonRating, string> = {
  tot: 'bg-success-600 text-white border-success-600',
  kha: 'bg-brand-600 text-white border-brand-600',
  trung_binh: 'bg-warning-500 text-white border-warning-500',
  yeu: 'bg-danger-600 text-white border-danger-600',
};
/** Màu chữ cho số liệu xếp loại */
export const LESSON_RATING_TEXT_CLASS: Record<LessonRating, string> = {
  tot: 'text-success-600',
  kha: 'text-brand-600',
  trung_binh: 'text-warning-600',
  yeu: 'text-danger-600',
};

export function lessonRatingLabel(r: LessonRating): string {
  return LESSON_RATING_LABEL[r];
}
