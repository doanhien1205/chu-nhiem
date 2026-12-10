import { GraduationCap } from 'lucide-react';
import { LEVEL4_LABEL, LEVEL4_ORDER, PERIOD_LABEL } from '../../../shared/labels';
import { LevelBadge } from '../../components/LevelBadge';
import { ScoreCell } from '../../components/ScoreCell';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { usePortalOverview } from '../api';
import { PortalPage, SectionTitle } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';

const LEVEL_NOTE: Record<string, string> = {
  T: 'Học tập: mọi môn ≥ 6,5 và ít nhất 6 môn ≥ 8,0; các môn nhận xét đều Đạt.',
  K: 'Học tập: mọi môn ≥ 5,0 và ít nhất 6 môn ≥ 6,5; các môn nhận xét đều Đạt.',
  D: 'Học tập: ít nhất 6 môn ≥ 5,0, không môn nào dưới 3,5.',
  CD: 'Các trường hợp còn lại – cần GVCN và gia đình phối hợp hỗ trợ.',
};

export function ScoresPage() {
  const q = usePortalOverview();
  return (
    <PortalPage title="Kết quả học tập" icon={<GraduationCap />} description="Điểm trung bình môn học kì hiện tại">
      <QueryBoundary query={q}>
        {(data) => {
          if (!data.settings.showScores) return <FeatureHidden what="kết quả học tập" />;
          const scores = data.scores;
          if (!scores || scores.subjects.length === 0) {
            return (
              <Card flush>
                <EmptyState icon={<GraduationCap />} title="Chưa có dữ liệu điểm" description="Điểm sẽ hiện khi GVCN và giáo viên bộ môn cập nhật." />
              </Card>
            );
          }
          return (
            <>
              <Card>
                <p className="text-sm font-medium text-fg-muted">{PERIOD_LABEL[scores.period]}</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-surface-muted p-3 text-center">
                    <p className="text-xs text-fg-muted">Mức học tập</p>
                    <LevelBadge level={scores.academic} emptyLabel="Chưa xếp" className="mt-1.5 px-3 py-1 text-sm" />
                  </div>
                  <div className="rounded-lg bg-surface-muted p-3 text-center">
                    <p className="text-xs text-fg-muted">Mức rèn luyện</p>
                    <LevelBadge level={scores.conduct} emptyLabel="Chưa xếp" className="mt-1.5 px-3 py-1 text-sm" />
                  </div>
                </div>
              </Card>

              <Card flush>
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <SectionTitle count={scores.subjects.length}>Các môn học</SectionTitle>
                  <span className="text-xs text-fg-muted">ĐTB / Đ–CĐ</span>
                </div>
                <ul className="divide-y divide-border">
                  {scores.subjects.map((s) => (
                    <li key={s.name} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] text-fg">{s.name}</span>
                        <span className="text-xs text-fg-subtle">{s.kind === 'score' ? 'Điểm số' : 'Nhận xét'}</span>
                      </span>
                      <ScoreCell value={s.value} bold className="text-lg" emptyLabel="Chưa có" />
                    </li>
                  ))}
                </ul>
              </Card>

              <Card padding="sm" className="text-sm">
                <p className="mb-2 font-semibold">Cách xếp mức (Thông tư 22/2021)</p>
                <ul className="flex flex-col gap-1.5">
                  {LEVEL4_ORDER.map((l) => (
                    <li key={l} className="flex items-start gap-2">
                      <LevelBadge level={l} size="sm" className="mt-0.5 w-16 justify-center" />
                      <span className="text-fg-muted">{LEVEL_NOTE[l] ?? LEVEL4_LABEL[l]}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-fg-subtle">
                  Điểm tô đỏ là dưới 5,0. Rèn luyện được GVCN xếp theo 4 mức Tốt/Khá/Đạt/Chưa đạt dựa trên ý thức, nề nếp của con.
                </p>
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </PortalPage>
  );
}
