import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueries } from '@tanstack/react-query';
import { Printer, RefreshCw, X } from 'lucide-react';
import type { CommentLevel, Guardian, Period, StudentReport, SubjectSemesterResult, SubjectYearResult, SummaryRow } from '../../../shared/types';
import {
  ATTENDANCE_KIND_LABEL,
  COMMENDATION_KIND_LABEL,
  GENDER_LABEL,
  GUARDIAN_RELATION_LABEL,
  LEVEL4_LABEL,
  MEASURE_LABEL,
  PERIOD_LABEL,
  PROMOTION_LABEL,
  REWARD_LABEL,
  STUDENT_STATUS_LABEL,
} from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/Checkbox';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { Skeleton } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { formatDate, formatPhone, matchesSearch, parseDate } from '../../lib/format';
import { periodRange } from '../../lib/semester';
import { formatSubjectValue } from './summaryUtils';

/* ------------------------------------------------------------------ */
/* Hộp thoại chọn học sinh                                              */
/* ------------------------------------------------------------------ */

export interface PickedStudent {
  id: number;
  name: string;
}

export function StudentPickerModal({
  open,
  onClose,
  rows,
  period,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  rows: ReadonlyArray<SummaryRow>;
  period: Period;
  onConfirm: (students: PickedStudent[]) => void;
}) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [q, setQ] = useState('');

  // mỗi lần mở: mặc định chọn tất cả học sinh đang học
  useEffect(() => {
    if (!open) return;
    setSelected(new Set(rows.filter((r) => r.status === 'active').map((r) => r.studentId)));
    setQ('');
  }, [open, rows]);

  const visible = useMemo(() => (q ? rows.filter((r) => matchesSearch(`${r.studentName} ${r.studentCode}`, q)) : rows), [rows, q]);
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.studentId));
  const someVisibleSelected = visible.some((r) => selected.has(r.studentId));

  const toggle = (id: number, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const toggleAll = (on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of visible) {
        if (on) next.add(r.studentId);
        else next.delete(r.studentId);
      }
      return next;
    });

  const confirm = () => {
    const picked = rows.filter((r) => selected.has(r.studentId)).map((r) => ({ id: r.studentId, name: r.studentName }));
    if (picked.length === 0) return;
    onConfirm(picked);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="In phiếu liên lạc"
      description={`${PERIOD_LABEL[period]} · chọn học sinh cần in (mỗi phiếu một trang A4)`}
      size="md"
      flush
      footer={
        <>
          <span className="mr-auto text-sm text-fg-muted">
            Đã chọn <span className="font-semibold text-fg tabular-nums">{selected.size}</span>/{rows.length}
          </span>
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button leftIcon={<Printer />} onClick={confirm} disabled={selected.size === 0}>
            Xem và in {selected.size > 0 ? `${selected.size} phiếu` : ''}
          </Button>
        </>
      }
    >
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-surface px-5 py-3">
        <Checkbox
          checked={allVisibleSelected}
          indeterminate={!allVisibleSelected && someVisibleSelected}
          onCheckedChange={toggleAll}
          aria-label="Chọn tất cả"
          label={<span className="sr-only">Chọn tất cả</span>}
        />
        <SearchInput value={q} onValueChange={setQ} placeholder="Tìm học sinh…" size="sm" className="flex-1" aria-label="Tìm học sinh" />
      </div>
      {visible.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-fg-muted">Không có học sinh nào khớp.</p>
      ) : (
        <ul className="divide-y divide-border px-5">
          {visible.map((r) => (
            <li key={r.studentId} className="py-2">
              <Checkbox
                checked={selected.has(r.studentId)}
                onCheckedChange={(on) => toggle(r.studentId, on)}
                label={
                  <span className="inline-flex items-center gap-2">
                    {r.studentName}
                    {r.status !== 'active' && <span className="text-xs font-normal text-fg-muted">({STUDENT_STATUS_LABEL[r.status]})</span>}
                  </span>
                }
                description={r.studentCode ? `Mã HS: ${r.studentCode}` : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Vùng xem trước + in hàng loạt                                        */
/* ------------------------------------------------------------------ */

/**
 * Cơ chế in: vùng này được portal ra <body> (ngoài #root) và trong lúc mở, #root được gắn
 * `data-print-hide` → CSS `@media print [data-print-hide]{display:none}` của styles.css ẩn toàn bộ ứng dụng,
 * chỉ còn các phiếu; thanh công cụ của vùng này cũng mang `data-print-hide`.
 * Mỗi phiếu dùng `.print-break` (trừ phiếu cuối) để sang trang A4 mới.
 */
export function ReportPrintView({ students, period, onClose }: { students: ReadonlyArray<PickedStudent>; period: Period; onClose: () => void }) {
  const results = useQueries({
    queries: students.map((s) => ({
      queryKey: keys.report(s.id, period),
      queryFn: () => ep.getStudentReport(s.id, period),
      staleTime: 60_000,
    })),
  });

  useEffect(() => {
    const root = document.getElementById('root');
    root?.setAttribute('data-print-hide', '');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      root?.removeAttribute('data-print-hide');
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const loaded = results.filter((r) => r.data !== undefined).length;
  const failed = results.filter((r) => r.isError).length;
  const pending = results.some((r) => r.isPending);
  const retryFailed = () => {
    for (const r of results) if (r.isError) void r.refetch();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] overflow-y-auto bg-surface-sunken print:static print:overflow-visible print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước phiếu liên lạc"
    >
      <div data-print-hide className="sticky top-0 z-10 border-b border-border bg-surface shadow-card">
        <div className="mx-auto flex max-w-[230mm] flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">Phiếu liên lạc – {PERIOD_LABEL[period]}</p>
            <p className="text-xs text-fg-muted" aria-live="polite">
              {pending ? `Đang tải ${loaded}/${students.length} phiếu…` : `Sẵn sàng ${loaded}/${students.length} phiếu`}
              {failed > 0 && <span className="text-danger-600"> · {failed} lỗi</span>}
            </p>
          </div>
          {failed > 0 && (
            <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} onClick={retryFailed}>
              Tải lại phiếu lỗi
            </Button>
          )}
          <Button size="sm" leftIcon={<Printer />} onClick={() => window.print()} disabled={pending || loaded === 0} autoFocus>
            In {loaded > 0 ? `${loaded} phiếu` : ''}
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Đóng xem trước">
            <X />
          </Button>
        </div>
      </div>

      <div className="mx-auto flex max-w-[230mm] flex-col gap-6 p-4 print:max-w-none print:gap-0 print:p-0">
        {results.map((r, i) => {
          const st = students[i];
          const last = i === results.length - 1;
          if (r.data) return <ReportCard key={st?.id ?? i} report={r.data} pageBreak={!last} />;
          if (r.isError) {
            return (
              <div key={st?.id ?? i} data-print-hide className="rounded-lg border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700 dark:border-danger-800 dark:bg-danger-800/20 dark:text-danger-200">
                Không tải được phiếu của {st?.name ?? 'học sinh'}: {errorMessage(r.error)}
              </div>
            );
          }
          return (
            <div key={st?.id ?? i} data-print-hide className="rounded-lg border border-border bg-surface p-6">
              <Skeleton className="mb-3 h-5 w-1/2" />
              <Skeleton className="mb-2 h-3.5 w-full" />
              <Skeleton className="mb-2 h-3.5 w-5/6" />
              <Skeleton className="h-40 w-full" />
            </div>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Một phiếu liên lạc (khổ A4)                                          */
/* ------------------------------------------------------------------ */

function isSemesterSubjects(s: StudentReport['subjects']): s is SubjectSemesterResult[] {
  const first = s[0];
  return first !== undefined && 'semester' in first;
}
function isYearSubjects(s: StudentReport['subjects']): s is SubjectYearResult[] {
  const first = s[0];
  return first !== undefined && 'hk1' in first;
}

function primaryGuardian(gs: ReadonlyArray<Guardian>): Guardian | undefined {
  return gs.find((g) => g.isPrimary) ?? gs[0];
}

const cell = 'border border-gray-500 px-1.5 py-0.5 align-middle';
const headCell = `${cell} bg-gray-100 text-center font-semibold`;

function fmtCell(v: number | CommentLevel | null | undefined): string {
  return formatSubjectValue(v);
}

export function ReportCard({ report, pageBreak }: { report: StudentReport; pageBreak: boolean }) {
  const { classInfo, student, period } = report;
  const guardian = primaryGuardian(student.guardians);
  const range = periodRange(classInfo, period);
  const inRange = (d: string) => d >= range.from && d <= range.to;
  const violations = report.violations.filter((v) => inRange(v.date));
  const commendations = report.commendations.filter((c) => inRange(c.date));
  const generated = parseDate(report.generatedAt) ?? new Date();
  const conduct = period === 'hk1' ? report.conduct.hk1 : period === 'hk2' ? report.conduct.hk2 : (report.conduct.final ?? report.conduct.year);
  const a = report.academic;
  const semRows = isSemesterSubjects(report.subjects) ? report.subjects : null;
  const yearRows = !semRows && isYearSubjects(report.subjects) ? report.subjects : null;
  const incomplete = semRows ? semRows.some((s) => !s.complete) : (yearRows?.some((s) => !s.complete) ?? false);
  const isYear = period === 'year';

  return (
    <article
      lang="vi"
      className={cn(
        'mx-auto w-full max-w-[210mm] bg-white p-[12mm] text-[13px] leading-snug text-black shadow-card',
        'print:max-w-none print:p-0 print:shadow-none',
        pageBreak && 'print-break',
      )}
    >
      <header className="flex items-start justify-between gap-4 text-[11.5px] uppercase">
        <div>
          <p className="font-semibold">{classInfo.schoolName || 'Trường THCS'}</p>
          <p>
            Lớp {classInfo.name} · Năm học {classInfo.schoolYear}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold">Cộng hoà xã hội chủ nghĩa Việt Nam</p>
          <p className="font-semibold normal-case">Độc lập – Tự do – Hạnh phúc</p>
        </div>
      </header>

      <h2 className="mt-5 text-center text-[18px] font-bold tracking-wide uppercase">Phiếu liên lạc</h2>
      <p className="text-center font-semibold">
        {PERIOD_LABEL[period]} – Năm học {classInfo.schoolYear}
      </p>

      <section className="print-avoid-break mt-4 grid grid-cols-2 gap-x-6 gap-y-0.5">
        <p>
          <span className="text-gray-600">Họ và tên: </span>
          <span className="font-semibold">{student.fullName}</span>
        </p>
        <p>
          <span className="text-gray-600">Mã học sinh: </span>
          {student.code || '—'}
        </p>
        <p>
          <span className="text-gray-600">Ngày sinh: </span>
          {formatDate(student.dob) || '—'}
        </p>
        <p>
          <span className="text-gray-600">Giới tính: </span>
          {GENDER_LABEL[student.gender]}
        </p>
        <p className="col-span-2">
          <span className="text-gray-600">Phụ huynh: </span>
          {guardian ? (
            <>
              {guardian.name} ({GUARDIAN_RELATION_LABEL[guardian.relation]})
              {guardian.phone ? ` – SĐT ${formatPhone(guardian.phone)}` : ''}
            </>
          ) : (
            '—'
          )}
        </p>
        {student.status !== 'active' && (
          <p className="col-span-2 italic text-gray-600">
            Trạng thái: {STUDENT_STATUS_LABEL[student.status]}
            {student.leftAt ? ` (${formatDate(student.leftAt)})` : ''}
          </p>
        )}
      </section>

      <section className="mt-4">
        <h3 className="mb-1.5 text-[13px] font-bold uppercase">1. Kết quả học tập</h3>
        {semRows && semRows.length > 0 && (
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className={cn(headCell, 'text-left')}>Môn học</th>
                <th className={headCell}>ĐĐGtx</th>
                <th className={headCell}>ĐĐGgk</th>
                <th className={headCell}>ĐĐGck</th>
                <th className={headCell}>ĐTBmhk</th>
              </tr>
            </thead>
            <tbody>
              {semRows.map((s) => (
                <tr key={s.subjectId}>
                  <td className={cell}>
                    {s.name}
                    {!s.complete && <span title="Chưa đủ số lần đánh giá"> *</span>}
                  </td>
                  <td className={cn(cell, 'text-center tabular-nums')}>{s.tx.map((v) => fmtCell(v)).join('   ')}</td>
                  <td className={cn(cell, 'text-center tabular-nums')}>{fmtCell(s.gk)}</td>
                  <td className={cn(cell, 'text-center tabular-nums')}>{fmtCell(s.ck)}</td>
                  <td className={cn(cell, 'text-center font-semibold tabular-nums')}>{s.kind === 'score' ? fmtCell(s.average) : fmtCell(s.level)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {yearRows && yearRows.length > 0 && (
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className={cn(headCell, 'text-left')}>Môn học</th>
                <th className={headCell}>Học kì I</th>
                <th className={headCell}>Học kì II</th>
                <th className={headCell}>Cả năm</th>
                <th className={headCell}>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {yearRows.map((s) => (
                <tr key={s.subjectId}>
                  <td className={cell}>
                    {s.name}
                    {!s.complete && <span title="Chưa đủ dữ liệu"> *</span>}
                  </td>
                  <td className={cn(cell, 'text-center tabular-nums')}>{fmtCell(s.hk1)}</td>
                  <td className={cn(cell, 'text-center tabular-nums')}>{fmtCell(s.hk2)}</td>
                  <td className={cn(cell, 'text-center font-semibold tabular-nums')}>{fmtCell(s.year)}</td>
                  <td className={cn(cell, 'text-center text-[11.5px]')}>
                    {s.retest !== null ? `Kiểm tra lại: ${fmtCell(s.retest)} (trước: ${fmtCell(s.yearBeforeRetest)})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!semRows && !yearRows && <p className="italic text-gray-600">Chưa có dữ liệu điểm.</p>}
        {incomplete && <p className="mt-1 text-[11px] italic text-gray-600">(*) Môn chưa đủ số lần đánh giá theo quy định.</p>}
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-gray-600">Mức kết quả học tập:</dt>
          <dd className="font-semibold">
            {a.level ? LEVEL4_LABEL[a.level] : 'Chưa đủ dữ liệu'}
            {a.adjusted && (
              <span className="font-normal">
                {' '}
                (đã điều chỉnh lên mức liền kề{a.adjustedBySubjectName ? ` do môn ${a.adjustedBySubjectName}` : ''} – TT22 Điều 9 khoản 3)
              </span>
            )}
          </dd>
          <dt className="text-gray-600">Kết quả rèn luyện:</dt>
          <dd className="font-semibold">
            {conduct ? LEVEL4_LABEL[conduct] : 'Chưa xếp mức'}
            {isYear && report.conduct.summer && <span className="font-normal"> (sau rèn luyện trong hè)</span>}
          </dd>
          {isYear && report.reward && (
            <>
              <dt className="text-gray-600">Danh hiệu:</dt>
              <dd className="font-semibold">{REWARD_LABEL[report.reward]}</dd>
            </>
          )}
          {isYear && report.promotion && (
            <>
              <dt className="text-gray-600">Xét lên lớp:</dt>
              <dd>
                <span className="font-semibold">{PROMOTION_LABEL[report.promotion.status]}</span>
                {report.promotion.retestSubjects.length > 0 && (
                  <span> – môn kiểm tra lại: {report.promotion.retestSubjects.map((s) => `${s.name} (${fmtCell(s.value)})`).join(', ')}</span>
                )}
              </dd>
            </>
          )}
        </dl>
      </section>

      <section className="print-avoid-break mt-3">
        <h3 className="mb-1 text-[13px] font-bold uppercase">2. Chuyên cần và nền nếp</h3>
        <p>
          <span className="text-gray-600">Nghỉ học: </span>
          <span className="font-semibold">{report.absences.total} buổi</span>
          {report.absences.total > 0 && (
            <span>
              {' '}
              ({ATTENDANCE_KIND_LABEL.co_phep.toLowerCase()} {report.absences.excused}, {ATTENDANCE_KIND_LABEL.khong_phep.toLowerCase()} {report.absences.unexcused})
            </span>
          )}
        </p>
        <p className="mt-0.5">
          <span className="text-gray-600">Vi phạm nội quy trong kì: </span>
          {violations.length === 0 ? <span className="font-semibold">Không</span> : <span className="font-semibold">{violations.length} lần</span>}
        </p>
        {violations.length > 0 && (
          <ul className="ml-4 list-disc">
            {violations.map((v) => (
              <li key={v.id}>
                {formatDate(v.date)}: {v.title}
                {v.measure ? ` – ${MEASURE_LABEL[v.measure]}` : ''}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-0.5">
          <span className="text-gray-600">Khen thưởng: </span>
          {commendations.length === 0 && !(isYear && report.reward) ? 'Không' : ''}
          {isYear && report.reward ? REWARD_LABEL[report.reward] : ''}
        </p>
        {commendations.length > 0 && (
          <ul className="ml-4 list-disc">
            {commendations.map((c) => (
              <li key={c.id}>
                {formatDate(c.date)}: {c.title || COMMENDATION_KIND_LABEL[c.kind]}
                {c.title ? ` (${COMMENDATION_KIND_LABEL[c.kind]})` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="print-avoid-break mt-3">
        <h3 className="mb-1 text-[13px] font-bold uppercase">3. Nhận xét của giáo viên chủ nhiệm</h3>
        {report.conductComment ? (
          <p className="whitespace-pre-line">{report.conductComment}</p>
        ) : (
          <div aria-hidden="true" className="flex flex-col gap-3 pt-1">
            <div className="border-b border-dotted border-gray-500" />
            <div className="border-b border-dotted border-gray-500" />
          </div>
        )}
      </section>

      <footer className="print-avoid-break mt-5">
        <p className="text-right italic">
          Ngày {generated.getDate()} tháng {generated.getMonth() + 1} năm {generated.getFullYear()}
        </p>
        <div className="mt-1 grid grid-cols-2 gap-6 text-center">
          <div>
            <p className="font-bold uppercase">Ý kiến của cha mẹ học sinh</p>
            <div aria-hidden="true" className="mt-5 flex flex-col gap-4 px-2">
              <div className="border-b border-dotted border-gray-500" />
              <div className="border-b border-dotted border-gray-500" />
              <div className="border-b border-dotted border-gray-500" />
            </div>
          </div>
          <div>
            <p className="font-bold uppercase">Giáo viên chủ nhiệm</p>
            <p className="text-[11px] italic text-gray-600">(Ký và ghi rõ họ tên)</p>
            <p className="mt-14 font-semibold">{classInfo.teacherName || ''}</p>
          </div>
        </div>
      </footer>
    </article>
  );
}
