/**
 * Chế độ "Tổng hợp": học sinh × môn (ĐTBmhk / Đ-CĐ của kì đang chọn, ĐTBmcn khi chọn cả năm)
 * + mức kết quả học tập (TT22 Điều 9, dấu * khi đã điều chỉnh). Bấm hàng → hồ sơ học sinh.
 */
import { useNavigate } from 'react-router';
import { Users } from 'lucide-react';
import type { Level4, Period } from '../../../shared/types';
import { LEVEL4_LABEL, LEVEL4_ORDER, PERIOD_LABEL, REWARD_LABEL } from '../../../shared/labels';
import { toTenths } from '../../../domain';
import { useClassSummary } from '../../api/hooks';
import { LevelBadge } from '../../components/LevelBadge';
import { ScoreCell } from '../../components/ScoreCell';
import { Badge, Card, EmptyState, ErrorState, SkeletonTable } from '../../components/ui';
import { cn } from '../../lib/cn';

export interface SummaryViewProps {
  classId: number;
  period: Period;
}

export function SummaryView({ classId, period }: SummaryViewProps) {
  const q = useClassSummary(classId, period);
  const navigate = useNavigate();

  if (q.isPending) return <SkeletonTable rows={10} cols={8} />;
  if (q.isError) return <ErrorState title="Không tải được bảng tổng hợp" error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />;

  const { rows, distribution } = q.data;
  const subjects = q.data.subjects.filter((s) => s.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const isYear = period === 'year';

  if (rows.length === 0) {
    return (
      <Card flush>
        <EmptyState icon={<Users />} title="Lớp chưa có học sinh" description="Thêm học sinh và nhập điểm để xem bảng tổng hợp." />
      </Card>
    );
  }

  const open = (studentId: number) => void navigate(`/hoc-sinh/${studentId}`);
  const adjustedCount = rows.filter((r) => r.academic.adjusted).length;

  return (
    <Card flush>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 text-sm">
        <span className="text-xs font-medium text-fg-muted uppercase">Kết quả học tập {PERIOD_LABEL[period]}</span>
        {LEVEL4_ORDER.map((lv: Level4) => (
          <span key={lv} className="inline-flex items-center gap-1.5">
            <LevelBadge level={lv} size="sm" />
            <span className="font-semibold tabular-nums">{distribution.academic[lv]}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <LevelBadge level={null} size="sm" emptyLabel="Chưa xếp" />
          <span className="font-semibold tabular-nums">{distribution.academic.none}</span>
        </span>
        {isYear && (
          <span className="ml-auto text-xs text-fg-muted">
            Xuất sắc {distribution.rewards.xuat_sac} · Giỏi {distribution.rewards.gioi}
          </span>
        )}
      </div>

      <div className="max-h-[calc(100dvh-14rem)] overflow-auto scrollbar-thin" role="region" aria-label={`Bảng tổng hợp ${PERIOD_LABEL[period]}`}>
        <table className="table-sheet">
          <thead>
            <tr>
              <th className="w-10">STT</th>
              <th className="w-20">Mã</th>
              <th className="sticky-col min-w-48">Họ và tên</th>
              {subjects.map((s) => (
                <th key={s.id} title={`${s.name}${s.kind === 'comment' ? ' (Đ/CĐ)' : ''}`} className="min-w-14">
                  {s.shortName || s.name}
                </th>
              ))}
              <th className="min-w-28" title={isYear ? 'Mức kết quả học tập cả năm (TT22 Điều 9)' : 'Mức kết quả học tập học kì (TT22 Điều 9)'}>
                Kết quả học tập
              </th>
              {isYear && <th className="min-w-24">Khen thưởng</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={row.studentId}
                tabIndex={0}
                onClick={() => open(row.studentId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open(row.studentId);
                  }
                }}
                className="cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600"
                title="Mở hồ sơ học sinh"
              >
                <td className="text-fg-muted">{i + 1}</td>
                <td className="text-fg-muted">{row.studentCode || '—'}</td>
                <td className="sticky-col font-medium">{row.studentName}</td>
                {subjects.map((s) => {
                  const v = row.subjectValues[String(s.id)] ?? null;
                  const low = typeof v === 'number' && toTenths(v) < 50;
                  return (
                    <td key={s.id} className={cn(low && 'cell-low')}>
                      <ScoreCell value={v} />
                    </td>
                  );
                })}
                <td>
                  <span className="inline-flex items-center gap-0.5" title={row.academic.explanation.join('\n')}>
                    <LevelBadge level={row.academic.level} size="sm" emptyLabel="Chưa đủ dữ liệu" />
                    {row.academic.adjusted && (
                      <sup className="font-semibold text-brand-600" aria-label={`Đã điều chỉnh do môn ${row.academic.adjustedBySubjectName ?? ''}`}>
                        *
                      </sup>
                    )}
                  </span>
                </td>
                {isYear && (
                  <td>
                    {row.reward ? (
                      <Badge tone={row.reward === 'xuat_sac' ? 'success' : 'brand'} size="sm">
                        {REWARD_LABEL[row.reward]}
                      </Badge>
                    ) : (
                      <span className="text-fg-subtle">–</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-border px-4 py-2 text-xs text-fg-muted">
        {isYear ? 'ĐTBmcn = (ĐTBmhkI + 2 × ĐTBmhkII) / 3' : 'ĐTBmhk = (ΣĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (số ĐĐGtx + 5)'}; điểm đỏ: dưới 5,0. Mức {LEVEL4_LABEL.T}/{LEVEL4_LABEL.K}/
        {LEVEL4_LABEL.D}/{LEVEL4_LABEL.CD} theo TT22 Điều 9 khoản 2; dấu * = đã điều chỉnh lên mức liền kề theo khoản 3
        {adjustedCount > 0 ? ` (${adjustedCount} học sinh)` : ''}. Di chuột vào mức để xem giải thích; bấm hàng để mở hồ sơ.
      </p>
    </Card>
  );
}
