import { useState } from 'react';
import type { AcademicResult, CommentLevel, Period, Semester, StudentScoreOverview, SubjectSemesterResult } from '../../../shared/types';
import { LEVEL4_LABEL, PERIOD_LABEL, SCORE_KIND_LABEL } from '../../../shared/labels';
import { useStudentScores } from '../../api/hooks';
import { LevelBadge } from '../../components/LevelBadge';
import { ScoreCell } from '../../components/ScoreCell';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { TabPanel, Tabs, type TabItem } from '../../components/ui/Tabs';
import { cn } from '../../lib/cn';

type View = 'overview' | 'hk1' | 'hk2';
const VIEW_ITEMS: ReadonlyArray<TabItem<View>> = [
  { value: 'overview', label: 'Tổng hợp' },
  { value: 'hk1', label: 'Chi tiết điểm HK I' },
  { value: 'hk2', label: 'Chi tiết điểm HK II' },
];
const PREFIX = 'student-scores';

/** Giá trị hiển thị của một môn trong học kì: ĐTBmhk (môn điểm) hoặc Đ/CĐ (môn nhận xét). */
function semesterValue(r: SubjectSemesterResult | undefined): number | CommentLevel | null {
  if (!r) return null;
  return r.kind === 'score' ? r.average : r.level;
}

const MISSING_LABEL: Record<string, string> = { gk: 'GK', ck: 'CK' };
function missingLabel(m: string): string {
  return MISSING_LABEL[m] ?? m.toUpperCase();
}

export function StudentScoresTab({ studentId }: { studentId: number }) {
  const q = useStudentScores(studentId);
  const [view, setView] = useState<View>('overview');

  if (q.isPending) return <SkeletonTable rows={10} cols={4} />;
  if (q.isError) return <ErrorState error={q.error} title="Không tải được điểm" onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const data = q.data;
  if (data.subjects.length === 0) {
    return (
      <Card flush>
        <EmptyState title="Lớp chưa cấu hình môn học" description="Vào Cài đặt → Môn học để tạo bộ môn của lớp, sau đó nhập điểm ở trang Bảng điểm." />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Tabs items={VIEW_ITEMS} value={view} onChange={setView} variant="segmented" size="sm" idPrefix={PREFIX} aria-label="Chế độ xem điểm" />
      <TabPanel idPrefix={PREFIX} value="overview" active={view === 'overview'}>
        <Overview data={data} />
      </TabPanel>
      <TabPanel idPrefix={PREFIX} value="hk1" active={view === 'hk1'}>
        <SemesterDetail data={data} semester={1} />
      </TabPanel>
      <TabPanel idPrefix={PREFIX} value="hk2" active={view === 'hk2'}>
        <SemesterDetail data={data} semester={2} />
      </TabPanel>
    </div>
  );
}

// ---------------------------------------------------------------------

function Overview({ data }: { data: StudentScoreOverview }) {
  const exempt = new Set(data.student.exemptSubjectCodes);
  const subjects = [...data.subjects].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const hasRetest = data.year.some((y) => y.retest !== null);
  const periods: Period[] = ['hk1', 'hk2', 'year'];

  return (
    <div className="flex flex-col gap-4">
      <Card flush>
        <CardHeader divider title="Điểm trung bình các môn" description="ĐTBmhk từng học kì và ĐTBmcn cả năm (TT22/2021). Môn nhận xét hiển thị Đ / CĐ." />
        <Table bare>
          <Thead>
            <tr>
              <Th>Môn học</Th>
              <Th align="center">HK I</Th>
              <Th align="center">HK II</Th>
              <Th align="center">Cả năm</Th>
              {hasRetest && <Th align="center">Kiểm tra lại</Th>}
            </tr>
          </Thead>
          <Tbody>
            {subjects.map((s) => {
              const hk1 = data.semesters['1'].find((r) => r.subjectId === s.id);
              const hk2 = data.semesters['2'].find((r) => r.subjectId === s.id);
              const year = data.year.find((r) => r.subjectId === s.id);
              const isExempt = exempt.has(s.code);
              const cellTitle = (r: SubjectSemesterResult | undefined) =>
                r && !r.complete && r.missing.length ? `Thiếu: ${r.missing.map(missingLabel).join(', ')}` : undefined;
              return (
                <Tr key={s.id} className={cn(!s.isActive && 'opacity-60')}>
                  <Td>
                    <span className="font-medium">{s.name}</span>
                    {!s.isActive && <span className="ml-2 text-xs text-fg-subtle">(ngừng)</span>}
                  </Td>
                  <Td align="center" title={cellTitle(hk1)}>
                    <ScoreCell value={semesterValue(hk1)} exempt={isExempt} className={cn(hk1 && !hk1.complete && 'opacity-70')} />
                  </Td>
                  <Td align="center" title={cellTitle(hk2)}>
                    <ScoreCell value={semesterValue(hk2)} exempt={isExempt} className={cn(hk2 && !hk2.complete && 'opacity-70')} />
                  </Td>
                  <Td align="center">
                    <ScoreCell value={year?.year ?? null} exempt={isExempt} bold />
                    {year && year.retest !== null && year.yearBeforeRetest !== null && (
                      <span className="ml-1 text-[11px] text-fg-subtle" title="ĐTBmcn trước kiểm tra lại">
                        (<ScoreCell value={year.yearBeforeRetest} highThreshold={null} />)
                      </span>
                    )}
                  </Td>
                  {hasRetest && (
                    <Td align="center">
                      <ScoreCell value={year?.retest ?? null} exempt={isExempt} />
                    </Td>
                  )}
                </Tr>
              );
            })}
          </Tbody>
        </Table>
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {periods.map((p) => (
          <AcademicCard key={p} period={p} result={data.academic[p]} />
        ))}
      </div>
    </div>
  );
}

function AcademicCard({ period, result }: { period: Period; result: AcademicResult }) {
  const c = result.counts;
  return (
    <Card>
      <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">{PERIOD_LABEL[period]}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <span className="text-sm text-fg-muted">Kết quả học tập:</span>
        <LevelBadge level={result.level} variant="solid" emptyLabel="Chưa xếp" />
        {!result.complete && (
          <Badge tone="warning" size="sm">
            Chưa đủ dữ liệu
          </Badge>
        )}
      </div>
      {result.adjusted && result.rawLevel && (
        <p className="mt-2 text-xs text-fg-muted">
          Đã điều chỉnh từ mức <span className="font-medium text-fg">{LEVEL4_LABEL[result.rawLevel]}</span>
          {result.adjustedBySubjectName ? ` do môn ${result.adjustedBySubjectName}` : ''} (TT22 Điều 9 khoản 2).
        </p>
      )}
      {result.explanation.length > 0 && (
        <ul className="mt-2 list-disc pl-4 text-xs text-fg-muted">
          {result.explanation.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {result.weakSubjects.length > 0 && (
        <p className="mt-2 text-xs text-fg-muted">
          Môn kéo mức xuống:{' '}
          {result.weakSubjects.map((w, i) => (
            <span key={w.subjectId}>
              {i > 0 && ', '}
              {w.name} (<ScoreCell value={w.value} highThreshold={null} />)
            </span>
          ))}
        </p>
      )}
      <p className="mt-3 text-[11px] text-fg-subtle tabular-nums">
        ≥ 8,0: {c.ge8} · ≥ 6,5: {c.ge65} · ≥ 5,0: {c.ge5} · &lt; 3,5: {c.lt35} · CĐ: {c.commentCD} / {c.scoreSubjects + c.commentSubjects} môn
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------------

function SemesterDetail({ data, semester }: { data: StudentScoreOverview; semester: Semester }) {
  const rows = data.semesters[semester === 1 ? '1' : '2'];
  const order = new Map(data.subjects.map((s) => [s.id, s.sortOrder] as const));
  const sorted = [...rows].sort((a, b) => (order.get(a.subjectId) ?? 0) - (order.get(b.subjectId) ?? 0) || a.subjectId - b.subjectId);
  const txMax = Math.max(1, ...sorted.map((r) => r.tx.length));
  const exempt = new Set(data.student.exemptSubjectCodes);

  if (sorted.length === 0) {
    return (
      <Card flush>
        <EmptyState size="sm" title={`Chưa có điểm ${PERIOD_LABEL[semester === 1 ? 'hk1' : 'hk2']}`} description="Nhập điểm ở trang Bảng điểm." />
      </Card>
    );
  }

  return (
    <Card flush>
      <CardHeader
        divider
        title={`Chi tiết điểm ${PERIOD_LABEL[semester === 1 ? 'hk1' : 'hk2']}`}
        description="Ô nền vàng = còn thiếu điểm theo số lần đánh giá quy định của môn."
      />
      <Table bare dense>
        <Thead>
          <tr>
            <Th>Môn học</Th>
            {Array.from({ length: txMax }, (_, i) => (
              <Th key={i} align="center" title={SCORE_KIND_LABEL.tx}>
                TX{i + 1}
              </Th>
            ))}
            <Th align="center" title={SCORE_KIND_LABEL.gk}>
              GK
            </Th>
            <Th align="center" title={SCORE_KIND_LABEL.ck}>
              CK
            </Th>
            <Th align="center">ĐTBmhk</Th>
            <Th>Thiếu</Th>
          </tr>
        </Thead>
        <Tbody>
          {sorted.map((r) => {
            const isExempt = exempt.has(r.code);
            const missing = new Set(r.missing);
            const cellClass = (key: string) => cn(missing.has(key) && !isExempt && 'bg-warning-50 dark:bg-warning-800/20');
            return (
              <Tr key={r.subjectId}>
                <Td>
                  <span className="font-medium">{r.name}</span>
                </Td>
                {Array.from({ length: txMax }, (_, i) => (
                  <Td key={i} align="center" className={cellClass(`tx${i + 1}`)}>
                    {i < r.tx.length || missing.has(`tx${i + 1}`) ? <ScoreCell value={r.tx[i] ?? null} exempt={isExempt} /> : <span className="text-fg-subtle">·</span>}
                  </Td>
                ))}
                <Td align="center" className={cellClass('gk')}>
                  <ScoreCell value={r.gk} exempt={isExempt} />
                </Td>
                <Td align="center" className={cellClass('ck')}>
                  <ScoreCell value={r.ck} exempt={isExempt} />
                </Td>
                <Td align="center">
                  <ScoreCell value={semesterValue(r)} exempt={isExempt} bold />
                </Td>
                <Td>
                  {isExempt ? (
                    <span className="text-xs text-fg-subtle">Miễn</span>
                  ) : r.missing.length === 0 ? (
                    <Badge tone="success" size="sm" variant="outline">
                      Đủ
                    </Badge>
                  ) : (
                    <span className="text-xs text-warning-700 dark:text-warning-100">{r.missing.map(missingLabel).join(', ')}</span>
                  )}
                </Td>
              </Tr>
            );
          })}
        </Tbody>
      </Table>
    </Card>
  );
}
