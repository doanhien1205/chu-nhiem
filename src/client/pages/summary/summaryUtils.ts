import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ClassSummary, CommentLevel, Level4, Period, PromotionStatus, SummaryRow } from '../../../shared/types';
import { LEVEL4_LABEL, LEVEL4_RANK, PROMOTION_LABEL, REWARD_LABEL, formatScore } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { api } from '../../api/http';
import { keys } from '../../api/keys';
import { compareVietnameseNames } from '../../lib/format';

export const PERIODS: readonly Period[] = ['hk1', 'hk2', 'year'];

export function isPeriod(v: string | null | undefined): v is Period {
  return v === 'hk1' || v === 'hk2' || v === 'year';
}

/**
 * GET /classes/:id/summary?period=&includeInactive=
 * `ep.getClassSummary` không có tham số includeInactive → gọi `api()` thô khi bật
 * (giả định máy chủ nhận `includeInactive=true`, khớp `LoadClassResultsOptions.includeInactive` phía server).
 * Khoá nằm dưới `keys.summary` để `useInvalidate().scores()` vẫn làm mới được.
 */
export function useSummaryQuery(classId: number, period: Period, includeInactive: boolean) {
  return useQuery({
    queryKey: [...keys.summary(classId, period), { includeInactive }] as const,
    queryFn: () =>
      includeInactive
        ? api<ClassSummary>(`/classes/${classId}/summary`, { query: { period, includeInactive: 'true' } })
        : ep.getClassSummary(classId, period),
    placeholderData: keepPreviousData,
  });
}

export type LevelKey = Level4 | 'none';
export const LEVEL_KEYS: readonly LevelKey[] = ['T', 'K', 'D', 'CD', 'none'];
export const LEVEL_KEY_LABEL: Record<LevelKey, string> = { ...LEVEL4_LABEL, none: 'Chưa đủ dữ liệu' };

/** Các trạng thái cần xử lý cuối năm (không phải "được lên lớp") */
export const NEEDS_ACTION_STATUSES: readonly PromotionStatus[] = ['kiem_tra_lai', 'ren_luyen_he', 'kiem_tra_lai_va_ren_luyen_he', 'o_lai_lop'];

/** Giá trị môn → chuỗi hiển thị ("7,5" / "Đ" / "CĐ" / "–") */
export function formatSubjectValue(v: number | CommentLevel | null | undefined): string {
  if (v === null || v === undefined) return '–';
  if (typeof v === 'number') return formatScore(v);
  return v === 'D' ? 'Đ' : 'CĐ';
}

/** ĐTB trung bình các môn điểm số của một học sinh (làm tròn 1 chữ số), null khi chưa có điểm nào */
export function studentAverage(row: SummaryRow): number | null {
  let sum = 0;
  let n = 0;
  for (const v of Object.values(row.subjectValues)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      sum += v;
      n++;
    }
  }
  if (n === 0) return null;
  return Math.round((sum / n) * 10) / 10;
}

export interface HistogramBin {
  key: string;
  label: string;
  /** [min, max) ; max = Infinity cho bậc cuối */
  min: number;
  max: number;
  count: number;
}

export const HISTOGRAM_BINS: ReadonlyArray<Omit<HistogramBin, 'count'>> = [
  { key: 'lt35', label: '< 3,5', min: -Infinity, max: 3.5 },
  { key: '35_5', label: '3,5 – 5', min: 3.5, max: 5 },
  { key: '5_65', label: '5 – 6,5', min: 5, max: 6.5 },
  { key: '65_8', label: '6,5 – 8', min: 6.5, max: 8 },
  { key: 'ge8', label: '≥ 8', min: 8, max: Infinity },
];

/** Phân bố ĐTB trung bình các môn của học sinh theo khoảng; `noData` = số HS chưa có điểm */
export function histogram(rows: ReadonlyArray<SummaryRow>): { bins: HistogramBin[]; noData: number } {
  const bins: HistogramBin[] = HISTOGRAM_BINS.map((b) => ({ ...b, count: 0 }));
  let noData = 0;
  for (const r of rows) {
    const avg = studentAverage(r);
    if (avg === null) {
      noData++;
      continue;
    }
    const bin = bins.find((b) => avg >= b.min && avg < b.max);
    if (bin) bin.count++;
  }
  return { bins, noData };
}

export type SortDir = 'asc' | 'desc';
export type SortKey = 'order' | 'name' | 'academic' | 'conduct' | 'absences' | 'violations' | `subject:${number}`;

function levelRank(l: Level4 | null | undefined): number {
  return l ? LEVEL4_RANK[l] : -1;
}

function subjectRank(v: number | CommentLevel | null | undefined): number {
  if (typeof v === 'number') return v;
  if (v === 'D') return 10.5; // Đ xếp trên mọi điểm số
  if (v === 'CD') return -0.5;
  return -1;
}

/** Sắp xếp bản sao danh sách theo cột; ổn định (giữ thứ tự gốc khi bằng nhau) */
export function sortRows(rows: ReadonlyArray<SummaryRow>, key: SortKey, dir: SortDir): SummaryRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  const indexed = rows.map((r, i) => ({ r, i }));
  const cmp = (a: SummaryRow, b: SummaryRow): number => {
    switch (key) {
      case 'order':
        return 0;
      case 'name':
        return compareVietnameseNames(a.studentName, b.studentName);
      case 'academic':
        return levelRank(a.academic.level) - levelRank(b.academic.level);
      case 'conduct':
        return levelRank(a.conduct) - levelRank(b.conduct);
      case 'absences':
        return a.absences - b.absences;
      case 'violations':
        return a.violations - b.violations;
      default: {
        const id = key.slice('subject:'.length);
        return subjectRank(a.subjectValues[id]) - subjectRank(b.subjectValues[id]);
      }
    }
  };
  indexed.sort((x, y) => {
    const c = cmp(x.r, y.r) * sign;
    return c !== 0 ? c : x.i - y.i;
  });
  return indexed.map((x) => x.r);
}

/** Sao chép văn bản vào clipboard; trả false nếu trình duyệt chặn */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* rơi xuống cách cũ */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export interface NamedListItem {
  studentId: number;
  name: string;
  detail: string;
}

/** Danh sách khen thưởng cuối năm (Xuất sắc trước, Giỏi sau) */
export function rewardList(rows: ReadonlyArray<SummaryRow>): NamedListItem[] {
  const order = { xuat_sac: 0, gioi: 1 } as const;
  return rows
    .filter((r) => r.reward !== null)
    .sort((a, b) => order[a.reward ?? 'gioi'] - order[b.reward ?? 'gioi'])
    .map((r) => ({ studentId: r.studentId, name: r.studentName, detail: r.reward ? REWARD_LABEL[r.reward] : '' }));
}

/** Danh sách kiểm tra lại / rèn luyện hè / không lên lớp */
export function promotionActionList(rows: ReadonlyArray<SummaryRow>): NamedListItem[] {
  return rows
    .filter((r) => r.promotion && NEEDS_ACTION_STATUSES.includes(r.promotion.status))
    .map((r) => {
      const p = r.promotion;
      if (!p) return { studentId: r.studentId, name: r.studentName, detail: '' };
      const subjects = p.retestSubjects.map((s) => `${s.name} (${formatSubjectValue(s.value)})`).join(', ');
      const detail = PROMOTION_LABEL[p.status] + (subjects ? `: ${subjects}` : '');
      return { studentId: r.studentId, name: r.studentName, detail };
    });
}

/** Học sinh cần quan tâm: học tập Chưa đạt, Đạt nhờ điều chỉnh, hoặc nghỉ nhiều */
export function attentionList(rows: ReadonlyArray<SummaryRow>, absenceThreshold: number): NamedListItem[] {
  const out: NamedListItem[] = [];
  for (const r of rows) {
    const reasons: string[] = [];
    const a = r.academic;
    if (a.level === 'CD') {
      const weak = a.weakSubjects.map((w) => `${w.name} ${formatSubjectValue(w.value)}`).join(', ');
      reasons.push('Học tập Chưa đạt' + (weak ? ` (${weak})` : ''));
    } else if (a.level === 'D' && a.adjusted) {
      reasons.push('Đạt nhờ điều chỉnh' + (a.adjustedBySubjectName ? ` (môn ${a.adjustedBySubjectName})` : ''));
    }
    if (r.conduct === 'CD') reasons.push('Rèn luyện Chưa đạt');
    if (r.absences >= absenceThreshold) reasons.push(`Nghỉ ${r.absences} buổi`);
    if (reasons.length > 0) out.push({ studentId: r.studentId, name: r.studentName, detail: reasons.join('; ') });
  }
  return out;
}

/** Văn bản để sao chép: "1. Họ tên – chi tiết" mỗi dòng */
export function listToText(title: string, items: ReadonlyArray<NamedListItem>): string {
  const lines = items.map((it, i) => `${i + 1}. ${it.name}${it.detail ? ` – ${it.detail}` : ''}`);
  return [title, ...lines].join('\n');
}
