import { useState, type ReactNode } from 'react';
import { Printer } from 'lucide-react';
import type { Level4, Period, StudentReport, SubjectSemesterResult, SubjectYearResult } from '../../../shared/types';
import { COMMENT_LABEL_FULL, GENDER_LABEL, LEVEL4_LABEL, MEASURE_LABEL, PERIOD_LABEL, PROMOTION_LABEL, REWARD_LABEL } from '../../../shared/labels';
import { useStudentReport } from '../../api/hooks';
import { ScoreCell } from '../../components/ScoreCell';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { formatDate, formatPhone } from '../../lib/format';

const PERIOD_OPTIONS: ReadonlyArray<SelectOption<Period>> = (['hk1', 'hk2', 'year'] as const).map((p) => ({ value: p, label: PERIOD_LABEL[p] }));

export interface StudentReportTabProps {
  studentId: number;
  /** Kì mặc định (theo ngày hôm nay) */
  defaultPeriod: Period;
}

/**
 * Tab "Phiếu liên lạc": chọn kì → GET /students/:id/report → phiếu in được.
 * Khi in, mọi phần ngoài phiếu được ẩn bằng `data-print-hide` (styles.css); phần chỉ hiện khi in dùng `.print-only`.
 */
export function StudentReportTab({ studentId, defaultPeriod }: StudentReportTabProps) {
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const q = useStudentReport(studentId, period);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3" data-print-hide>
        <Select
          label="Kì đánh giá"
          options={PERIOD_OPTIONS}
          value={period}
          onValueChange={(v) => v !== '' && setPeriod(v)}
          containerClassName="w-full sm:w-56"
          aria-label="Chọn kì đánh giá của phiếu liên lạc"
        />
        <Button leftIcon={<Printer />} onClick={() => window.print()} disabled={!q.data}>
          In phiếu
        </Button>
      </div>
      {q.isPending ? (
        <div className="rounded-lg border border-border bg-surface p-6">
          <SkeletonText lines={12} />
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} title="Không lập được phiếu liên lạc" onRetry={() => void q.refetch()} retrying={q.isFetching} />
      ) : (
        <ReportSheet report={q.data} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Phiếu liên lạc
// ---------------------------------------------------------------------

function isYearResult(s: SubjectSemesterResult | SubjectYearResult): s is SubjectYearResult {
  return 'year' in s && !('semester' in s);
}

function levelText(level: Level4 | null): string {
  return level ? LEVEL4_LABEL[level] : 'Chưa xếp';
}

function conductForPeriod(report: StudentReport): Level4 | null {
  const c = report.conduct;
  if (report.period === 'hk1') return c.hk1;
  if (report.period === 'hk2') return c.hk2;
  return c.final ?? c.year;
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex gap-2', className)}>
      <span className="shrink-0 text-fg-muted">{label}:</span>
      <span className="min-w-0 font-medium text-fg">{children}</span>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mt-5 mb-2 border-b border-border pb-1 text-sm font-semibold tracking-wide uppercase">{children}</h3>;
}

const thClass = 'border border-border bg-surface-muted px-2 py-1.5 text-center text-xs font-semibold uppercase';
const tdClass = 'border border-border px-2 py-1.5 text-center';

export function ReportSheet({ report }: { report: StudentReport }) {
  const { classInfo, student, period, academic } = report;
  const all: ReadonlyArray<SubjectSemesterResult | SubjectYearResult> = report.subjects;
  const yearSubjects = all.filter(isYearResult);
  const semSubjects = all.filter((s): s is SubjectSemesterResult => !isYearResult(s));
  const isYear = period === 'year';
  const hasRetest = yearSubjects.some((s) => s.retest !== null);
  const exempt = new Set(student.exemptSubjectCodes);
  const primary = student.guardians.find((g) => g.isPrimary) ?? student.guardians[0];
  const conduct = conductForPeriod(report);
  const txMax = Math.max(1, ...semSubjects.map((s) => s.tx.length));

  return (
    <article
      className="report-sheet mx-auto w-full max-w-3xl rounded-lg border border-border bg-surface p-6 text-sm text-fg print:max-w-none print:rounded-none print:border-0 print:p-0"
      aria-label="Phiếu liên lạc"
    >
      {/* Đầu phiếu */}
      <header className="flex flex-wrap items-start justify-between gap-2 text-xs uppercase">
        <div>
          <p className="font-semibold">{classInfo.schoolName || 'Trường THCS'}</p>
          <p>Lớp {classInfo.name}</p>
        </div>
        <div className="text-right">
          <p className="font-semibold">Năm học {classInfo.schoolYear}</p>
          <p>{PERIOD_LABEL[period]}</p>
        </div>
      </header>
      <h2 className="mt-5 text-center text-xl font-bold tracking-wide uppercase">Phiếu liên lạc</h2>
      <p className="text-center text-sm text-fg-muted">
        Kết quả học tập và rèn luyện {PERIOD_LABEL[period].toLowerCase()} – năm học {classInfo.schoolYear}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        <Field label="Họ và tên học sinh">
          <span className="text-base font-semibold">{student.fullName}</span>
        </Field>
        <Field label="Mã học sinh">
          <span className="font-mono">{student.code || '—'}</span>
        </Field>
        <Field label="Ngày sinh">{student.dob ? formatDate(student.dob) : '—'}</Field>
        <Field label="Giới tính">{GENDER_LABEL[student.gender]}</Field>
        <Field label="Lớp">
          {classInfo.name} – {classInfo.schoolName || 'THCS'}
        </Field>
        <Field label="GVCN">
          {classInfo.teacherName || '—'}
          {classInfo.teacherPhone ? ` · ${formatPhone(classInfo.teacherPhone)}` : ''}
        </Field>
        {primary && (
          <Field label="Phụ huynh" className="sm:col-span-2">
            {primary.name}
            {primary.phone ? ` · ${formatPhone(primary.phone)}` : ''}
          </Field>
        )}
      </div>

      {/* Bảng điểm */}
      <SectionTitle>1. Kết quả học tập các môn</SectionTitle>
      {all.length === 0 ? (
        <p className="text-fg-muted">Chưa có dữ liệu điểm.</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cn(thClass, 'text-left')}>Môn học</th>
              {isYear ? (
                <>
                  <th className={thClass}>Học kì I</th>
                  <th className={thClass}>Học kì II</th>
                  <th className={thClass}>Cả năm</th>
                  {hasRetest && <th className={thClass}>Kiểm tra lại</th>}
                </>
              ) : (
                <>
                  {Array.from({ length: txMax }, (_, i) => (
                    <th key={i} className={thClass}>
                      ĐĐGtx{txMax > 1 ? i + 1 : ''}
                    </th>
                  ))}
                  <th className={thClass}>ĐĐGgk</th>
                  <th className={thClass}>ĐĐGck</th>
                  <th className={thClass}>ĐTBmhk</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {isYear
              ? yearSubjects.map((s) => {
                  const ex = exempt.has(s.code);
                  return (
                    <tr key={s.subjectId}>
                      <td className={cn(tdClass, 'text-left font-medium')}>{s.name}</td>
                      <td className={tdClass}>
                        <ScoreCell value={s.hk1} exempt={ex} />
                      </td>
                      <td className={tdClass}>
                        <ScoreCell value={s.hk2} exempt={ex} />
                      </td>
                      <td className={tdClass}>
                        <ScoreCell value={s.year} exempt={ex} bold />
                      </td>
                      {hasRetest && (
                        <td className={tdClass}>
                          <ScoreCell value={s.retest} exempt={ex} />
                        </td>
                      )}
                    </tr>
                  );
                })
              : semSubjects.map((s) => {
                  const ex = exempt.has(s.code);
                  const value = s.kind === 'score' ? s.average : s.level;
                  return (
                    <tr key={s.subjectId}>
                      <td className={cn(tdClass, 'text-left font-medium')}>{s.name}</td>
                      {Array.from({ length: txMax }, (_, i) => (
                        <td key={i} className={tdClass}>
                          {i < s.tx.length ? <ScoreCell value={s.tx[i] ?? null} exempt={ex} /> : ''}
                        </td>
                      ))}
                      <td className={tdClass}>
                        <ScoreCell value={s.gk} exempt={ex} />
                      </td>
                      <td className={tdClass}>
                        <ScoreCell value={s.ck} exempt={ex} />
                      </td>
                      <td className={tdClass}>
                        <ScoreCell value={value} exempt={ex} bold />
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      )}
      <p className="mt-1 text-[11px] text-fg-subtle">Môn đánh giá bằng nhận xét: Đ = Đạt, CĐ = Chưa đạt. Điểm dưới 5,0 in đậm đỏ.</p>

      {/* Kết quả xếp loại */}
      <SectionTitle>2. Kết quả đánh giá</SectionTitle>
      <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
        <Field label="Kết quả học tập">
          {levelText(academic.level)}
          {academic.adjusted && academic.rawLevel && (
            <span className="ml-1 font-normal text-fg-muted">
              (điều chỉnh từ {LEVEL4_LABEL[academic.rawLevel]}
              {academic.adjustedBySubjectName ? ` do môn ${academic.adjustedBySubjectName}` : ''})
            </span>
          )}
          {!academic.complete && <span className="ml-1 font-normal text-fg-muted">(chưa đủ dữ liệu)</span>}
        </Field>
        <Field label="Kết quả rèn luyện">{levelText(conduct)}</Field>
        {report.reward && <Field label="Danh hiệu">{REWARD_LABEL[report.reward]}</Field>}
        {isYear && report.promotion && (
          <Field label="Kết quả cuối năm" className="sm:col-span-2">
            {PROMOTION_LABEL[report.promotion.status]}
            {report.promotion.retestSubjects.length > 0 && (
              <span className="ml-1 font-normal text-fg-muted">
                (kiểm tra lại: {report.promotion.retestSubjects.map((r) => r.name).join(', ')})
              </span>
            )}
          </Field>
        )}
        <Field label="Nghỉ học">
          {report.absences.total} buổi
          <span className="ml-1 font-normal text-fg-muted">
            (có phép {report.absences.excused}, không phép {report.absences.unexcused})
          </span>
        </Field>
        <Field label="Vi phạm nội quy">{report.violations.length > 0 ? `${report.violations.length} lần` : 'Không'}</Field>
      </div>
      {academic.explanation.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-xs text-fg-muted">
          {academic.explanation.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      {report.violations.length > 0 && (
        <>
          <SectionTitle>3. Vi phạm nội quy</SectionTitle>
          <ul className="list-disc pl-5">
            {report.violations.map((v) => (
              <li key={v.id}>
                <span className="tabular-nums">{formatDate(v.date)}</span>: {v.title || 'Vi phạm nội quy'}
                {v.measure ? ` – ${MEASURE_LABEL[v.measure]}` : ''}
              </li>
            ))}
          </ul>
        </>
      )}

      {report.commendations.length > 0 && (
        <>
          <SectionTitle>{report.violations.length > 0 ? '4' : '3'}. Khen thưởng</SectionTitle>
          <ul className="list-disc pl-5">
            {report.commendations.map((c) => (
              <li key={c.id}>
                <span className="tabular-nums">{formatDate(c.date)}</span>: {c.title}
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>Nhận xét của giáo viên chủ nhiệm</SectionTitle>
      {report.conductComment ? (
        <p className="whitespace-pre-line">{report.conductComment}</p>
      ) : (
        <div className="flex flex-col gap-3 pt-1" aria-hidden="true">
          <div className="border-b border-dotted border-border-strong" />
          <div className="border-b border-dotted border-border-strong" />
          <div className="border-b border-dotted border-border-strong" />
        </div>
      )}

      {/* Chữ ký */}
      <footer className="mt-8 grid grid-cols-2 gap-6 text-center text-sm print-avoid-break">
        <div>
          <p className="font-semibold uppercase">Phụ huynh học sinh</p>
          <p className="text-xs text-fg-muted">(Ký, ghi rõ họ tên)</p>
          <div className="h-16" />
          {primary && <p>{primary.name}</p>}
        </div>
        <div>
          <p className="text-xs text-fg-muted">{formatDate(report.generatedAt, "'Ngày' dd 'tháng' MM 'năm' yyyy")}</p>
          <p className="font-semibold uppercase">Giáo viên chủ nhiệm</p>
          <p className="text-xs text-fg-muted">(Ký, ghi rõ họ tên)</p>
          <div className="h-12" />
          <p>{classInfo.teacherName || ''}</p>
        </div>
      </footer>
      <p className="print-only mt-4 text-center text-[10px] text-fg-subtle">
        Phiếu lập từ Sổ chủ nhiệm lúc {formatDate(report.generatedAt, 'HH:mm dd/MM/yyyy')} · Mức: {Object.values(LEVEL4_LABEL).join(' / ')} · Môn nhận xét:{' '}
        {Object.values(COMMENT_LABEL_FULL).join(' / ')}
      </p>
    </article>
  );
}
