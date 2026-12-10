import { Suspense, lazy, useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { FileSpreadsheet, Printer, Settings } from 'lucide-react';
import { Link } from 'react-router';
import type { Period } from '../../shared/types';
import { PERIOD_LABEL } from '../../shared/labels';
import * as ep from '../api/endpoints';
import { useSettings } from '../api/hooks';
import { downloadBlob, errorMessage } from '../api/http';
import { Button } from '../components/ui/Button';
import { Callout, ErrorState } from '../components/ui/Callout';
import { PageHeader } from '../components/ui/PageHeader';
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton';
import { Switch } from '../components/ui/Switch';
import { Tabs } from '../components/ui/Tabs';
import { useToast } from '../components/ui/Toast';
import { cn } from '../lib/cn';
import { useLocalStorage } from '../lib/useLocalStorage';
import { useCurrentClass } from '../providers/ClassContext';
import { ReportPrintView, StudentPickerModal, type PickedStudent } from './summary/ReportCards';
import { SummaryLists } from './summary/SummaryLists';
import { SummaryStats } from './summary/SummaryStats';
import { SummaryTable } from './summary/SummaryTable';
import { PERIODS, isPeriod, useSummaryQuery } from './summary/summaryUtils';

// recharts khá nặng → tách chunk riêng, chỉ tải khi mở trang Tổng hợp
const SummaryCharts = lazy(() => import('./summary/SummaryCharts'));

const PERIOD_TABS = PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }));

function ChartsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3" aria-hidden="true">
      <SkeletonCard className="h-56" />
      <SkeletonCard className="h-56" />
      <SkeletonCard className="h-56" />
    </div>
  );
}

export function SummaryPage() {
  const { classId, classInfo, period: currentPeriod } = useCurrentClass();
  const toast = useToast();
  const settings = useSettings();
  const [params, setParams] = useSearchParams();
  const paramPeriod = params.get('period');
  const period: Period = isPeriod(paramPeriod) ? paramPeriod : currentPeriod;
  const [includeInactive, setIncludeInactive] = useLocalStorage<boolean>('summary.includeInactive', false);
  const [exporting, setExporting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [printStudents, setPrintStudents] = useState<PickedStudent[] | null>(null);

  const query = useSummaryQuery(classId, period, includeInactive);
  const summary = query.data;
  const stale = query.isFetching && query.isPlaceholderData;
  const absenceThreshold = settings.data?.alertThresholds.absenceInfo ?? 10;

  const setPeriod = (p: Period) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('period', p);
        return next;
      },
      { replace: true },
    );

  const onExport = async () => {
    setExporting(true);
    try {
      const blob = await ep.exportSummary(classId, period);
      downloadBlob(blob, `tong-hop-${classInfo.name}-${period}-${classInfo.schoolYear}.xlsx`);
      toast.success('Đã xuất bảng tổng hợp Excel');
    } catch (e) {
      toast.error('Không xuất được Excel', { description: errorMessage(e) });
    } finally {
      setExporting(false);
    }
  };

  const closePrint = useCallback(() => setPrintStudents(null), []);

  return (
    <>
      <PageHeader
        title="Tổng hợp"
        description={`Lớp ${classInfo.name} · Năm học ${classInfo.schoolYear} · kết quả học tập, rèn luyện, khen thưởng và xét lên lớp theo TT22/2021.`}
        actions={
          <>
            <Button variant="secondary" leftIcon={<FileSpreadsheet />} onClick={() => void onExport()} loading={exporting} disabled={!summary}>
              Xuất Excel
            </Button>
            <Button leftIcon={<Printer />} onClick={() => setPickerOpen(true)} disabled={!summary || summary.rows.length === 0}>
              In phiếu liên lạc
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs items={PERIOD_TABS} value={period} onChange={setPeriod} variant="segmented" aria-label="Chọn kì đánh giá" />
          <Switch checked={includeInactive} onCheckedChange={setIncludeInactive} label="Gồm HS đã chuyển/thôi học" size="sm" labelLeft />
        </div>
      </PageHeader>

      {query.isPending && (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <ChartsSkeleton />
          <SkeletonTable rows={8} cols={8} />
        </div>
      )}

      {query.isError && !summary && <ErrorState title="Không tải được bảng tổng hợp" error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />}

      {summary && (
        <div className={cn('flex flex-col gap-5 transition-opacity', stale && 'opacity-60')} aria-busy={stale || undefined}>
          {query.isError && (
            <Callout tone="warning" compact title="Dữ liệu có thể đã cũ">
              {errorMessage(query.error)}
            </Callout>
          )}
          {summary.subjects.filter((s) => s.isActive).length === 0 && (
            <Callout
              tone="info"
              title="Chưa cấu hình môn học"
              actions={
                <Link to="/cai-dat" className="inline-flex items-center gap-1 text-sm font-medium">
                  <Settings className="size-4" aria-hidden="true" /> Mở Cài đặt → Môn học
                </Link>
              }
            >
              Thêm bộ môn mặc định THCS để bảng tổng hợp có cột điểm từng môn.
            </Callout>
          )}

          <SummaryStats summary={summary} />

          <Suspense fallback={<ChartsSkeleton />}>
            <SummaryCharts summary={summary} />
          </Suspense>

          <section aria-labelledby="summary-table-heading" className="flex flex-col gap-3">
            <h2 id="summary-table-heading" className="text-base font-semibold">
              Bảng tổng hợp {PERIOD_LABEL[period].toLowerCase()}
            </h2>
            <SummaryTable summary={summary} />
          </section>

          <section aria-labelledby="summary-lists-heading" className="flex flex-col gap-3">
            <h2 id="summary-lists-heading" className="text-base font-semibold">
              Danh sách
            </h2>
            <SummaryLists summary={summary} absenceThreshold={absenceThreshold} />
          </section>
        </div>
      )}

      {summary && (
        <StudentPickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          rows={summary.rows}
          period={period}
          onConfirm={(students) => {
            setPickerOpen(false);
            setPrintStudents(students);
          }}
        />
      )}
      {printStudents && <ReportPrintView students={printStudents} period={period} onClose={closePrint} />}
    </>
  );
}
