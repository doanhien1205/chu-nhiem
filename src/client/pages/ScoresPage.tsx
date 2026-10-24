/**
 * Trang "Bảng điểm" (/diem): chọn môn + học kì, chế độ "Theo môn" (lưới nhập điểm) / "Tổng hợp" (học sinh × môn),
 * nhập/xuất Excel, panel kiểm tra lại (hè). Lựa chọn lưu trong URL (?subjectId=&semester=&view=).
 */
import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Download, FileSpreadsheet, Settings, Upload } from 'lucide-react';
import type { Period, Semester, Subject } from '../../shared/types';
import * as ep from '../api/endpoints';
import { useCurrentClass, useSubjects } from '../api/hooks';
import { downloadBlob, errorMessage } from '../api/http';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Select, SkeletonTable, Tabs, useToast } from '../components/ui';
import { semesterToPeriod } from '../lib/semester';
import { ImportScoresModal } from './scores/ImportScoresModal';
import { RetestPanel } from './scores/RetestPanel';
import { SubjectSelect } from './scores/SubjectSelect';
import { SubjectSheetView } from './scores/SubjectSheetView';
import { SummaryView } from './scores/SummaryView';
import { useUnsavedWarning } from './scores/useUnsavedWarning';

type View = 'subject' | 'summary';
type SemParam = '1' | '2' | 'year';

const VIEW_ITEMS: Array<{ value: View; label: string }> = [
  { value: 'subject', label: 'Theo môn' },
  { value: 'summary', label: 'Tổng hợp' },
];

function safeFileName(s: string): string {
  return s.replace(/[^\p{L}\p{N}-]+/gu, '') || 'lop';
}

export function ScoresPage() {
  const { classId, classInfo, semester: currentSemester } = useCurrentClass();
  const [sp, setSp] = useSearchParams();
  const toast = useToast();
  const subjectsQ = useSubjects(classId);

  const activeSubjects = useMemo(
    () => (subjectsQ.data ?? []).filter((s) => s.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [subjectsQ.data],
  );

  // ----- Trạng thái từ URL -----
  const view: View = sp.get('view') === 'summary' ? 'summary' : 'subject';
  const semRaw = sp.get('semester');
  const semParam: SemParam = semRaw === '1' || semRaw === '2' || semRaw === 'year' ? semRaw : currentSemester === 1 ? '1' : '2';
  const semester: Semester = semParam === '1' ? 1 : semParam === '2' ? 2 : currentSemester;
  const period: Period = view === 'summary' && semParam === 'year' ? 'year' : semesterToPeriod(semester);
  const subjectIdRaw = Number(sp.get('subjectId'));
  const subject: Subject | null = activeSubjects.find((s) => s.id === subjectIdRaw) ?? activeSubjects[0] ?? null;

  // ----- Thay đổi chưa lưu -----
  const [dirty, setDirty] = useState(false);
  useUnsavedWarning(dirty);
  const [pending, setPending] = useState<Record<string, string> | null>(null);

  const applyParams = useCallback(
    (patch: Record<string, string>) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) next.set(k, v);
          return next;
        },
        { replace: true },
      );
    },
    [setSp],
  );
  const requestParams = (patch: Record<string, string>) => {
    if (dirty) setPending(patch);
    else applyParams(patch);
  };

  // ----- Nhập / xuất Excel -----
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState<'template' | 'export' | null>(null);
  const download = async (kind: 'template' | 'export') => {
    setBusy(kind);
    try {
      const sem = period === 'year' ? undefined : semester;
      const blob = kind === 'template' ? await ep.getScoreImportTemplate(classId, sem) : await ep.exportScores(classId, sem);
      const suffix = sem ? `hk${sem}` : 'ca-nam';
      const name = safeFileName(classInfo.name);
      downloadBlob(blob, kind === 'template' ? `mau-nhap-diem-${name}-${suffix}.xlsx` : `bang-diem-${name}-${suffix}.xlsx`);
    } catch (e) {
      toast.error(kind === 'template' ? 'Không tải được mẫu nhập điểm' : 'Không xuất được bảng điểm', { description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const semOptions = useMemo<Array<{ value: SemParam; label: string }>>(
    () => [
      { value: '1', label: 'Học kì I' },
      { value: '2', label: 'Học kì II' },
      ...(view === 'summary' ? [{ value: 'year' as const, label: 'Cả năm' }] : []),
    ],
    [view],
  );
  const semValue: SemParam = view === 'summary' ? semParam : semester === 1 ? '1' : '2';
  const showRetest = (view === 'subject' && semester === 2) || (view === 'summary' && period === 'year');

  let content: React.ReactNode;
  if (subjectsQ.isPending) content = <SkeletonTable rows={10} cols={8} />;
  else if (subjectsQ.isError) {
    content = <ErrorState title="Không tải được danh sách môn học" error={subjectsQ.error} onRetry={() => void subjectsQ.refetch()} retrying={subjectsQ.isFetching} />;
  } else if (activeSubjects.length === 0) {
    content = (
      <Card flush>
        <EmptyState
          icon={<Settings />}
          title="Chưa có môn học"
          description="Tạo bộ môn mặc định THCS theo khối hoặc thêm môn thủ công trong Cài đặt → Môn học."
          action={
            <Link to="/cai-dat" className="text-sm font-medium">
              Mở Cài đặt
            </Link>
          }
        />
      </Card>
    );
  } else if (view === 'summary') {
    content = <SummaryView classId={classId} period={period} />;
  } else if (subject) {
    content = <SubjectSheetView key={`${subject.id}-${semester}`} classId={classId} subject={subject} semester={semester} onDirtyChange={setDirty} />;
  } else {
    content = null;
  }

  return (
    <>
      <PageHeader
        title="Bảng điểm"
        description="Nhập điểm theo môn và học kì (ĐĐGtx, ĐĐGgk, ĐĐGck); ĐTBmhk tính tức thời theo TT22 Điều 9."
        actions={
          <>
            <Button variant="secondary" size="sm" leftIcon={<FileSpreadsheet />} onClick={() => void download('template')} loading={busy === 'template'}>
              Tải mẫu nhập điểm
            </Button>
            <Button variant="secondary" size="sm" leftIcon={<Upload />} onClick={() => setImportOpen(true)} disabled={period === 'year'}>
              Nhập Excel
            </Button>
            <Button variant="secondary" size="sm" leftIcon={<Download />} onClick={() => void download('export')} loading={busy === 'export'}>
              Xuất bảng điểm
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <Tabs<View> variant="segmented" size="sm" items={VIEW_ITEMS} value={view} onChange={(v) => requestParams({ view: v })} aria-label="Chế độ xem" />
          {view === 'subject' && (
            <SubjectSelect subjects={activeSubjects} value={subject?.id ?? null} onChange={(id) => requestParams({ subjectId: String(id) })} disabled={activeSubjects.length === 0} />
          )}
          <Select<SemParam>
            aria-label="Học kì"
            options={semOptions}
            value={semValue}
            onValueChange={(v) => {
              if (v !== '') requestParams({ semester: v });
            }}
            className="w-36"
          />
          {dirty && <span className="text-xs font-medium text-warning-700 dark:text-warning-100">Có thay đổi chưa lưu</span>}
        </div>
      </PageHeader>

      <div className="flex flex-col gap-4">
        {content}
        {showRetest && activeSubjects.length > 0 && <RetestPanel classId={classId} subjects={activeSubjects} />}
      </div>

      <ImportScoresModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        classId={classId}
        semester={semester}
        onDownloadTemplate={() => void download('template')}
      />

      <ConfirmDialog
        open={pending !== null}
        tone="danger"
        title="Bỏ thay đổi chưa lưu?"
        description="Bạn còn ô điểm chưa lưu. Chuyển môn, học kì hoặc chế độ xem sẽ bỏ các thay đổi này."
        confirmLabel="Bỏ thay đổi"
        cancelLabel="Ở lại"
        onConfirm={() => {
          if (pending) applyParams(pending);
          setPending(null);
        }}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
