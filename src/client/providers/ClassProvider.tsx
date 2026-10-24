import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { School } from 'lucide-react';
import { classInputSchema } from '../../shared/schemas';
import * as ep from '../api/endpoints';
import { useCurrentClassQuery } from '../api/hooks';
import { errorMessage } from '../api/http';
import { keys } from '../api/keys';
import { BrandMark, CenteredScreen } from '../components/layout/CenteredScreen';
import { Button } from '../components/ui/Button';
import { Callout, ErrorState } from '../components/ui/Callout';
import { Card } from '../components/ui/Card';
import { DateInput } from '../components/ui/DateInput';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { LoadingBlock } from '../components/ui/Spinner';
import { useToast } from '../components/ui/Toast';
import { todayISO } from '../lib/format';
import { currentSemester, defaultSchoolYear, defaultSemesterDates, periodOfDate } from '../lib/semester';
import { ClassContext, type ClassContextValue } from './ClassContext';

/** Theo dõi ngày hôm nay (đổi khi qua nửa đêm trong lúc mở ứng dụng). */
function useToday(): string {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const t = window.setInterval(() => {
      const now = todayISO();
      setToday((prev) => (prev === now ? prev : now));
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);
  return today;
}

/**
 * Cung cấp lớp hiện tại cho toàn ứng dụng (GET /classes/current).
 * Chưa có lớp nào → màn hình "Tạo lớp đầu tiên" với form tạo nhanh tại chỗ.
 */
export function ClassProvider({ children }: { children: ReactNode }) {
  const query = useCurrentClassQuery();
  const today = useToday();
  const classInfo = query.data ?? null;

  const value = useMemo<ClassContextValue | null>(() => {
    if (!classInfo) return null;
    return {
      classInfo,
      classId: classInfo.id,
      semester: currentSemester(classInfo, today),
      period: periodOfDate(classInfo, today),
      today,
      refresh: () => query.refetch(),
    };
  }, [classInfo, today, query]);

  if (query.isPending) {
    return (
      <CenteredScreen width="sm">
        <BrandMark className="mb-6 justify-center" />
        <LoadingBlock label="Đang tải thông tin lớp…" className="py-6" />
      </CenteredScreen>
    );
  }

  if (query.isError) {
    return (
      <CenteredScreen width="sm">
        <BrandMark className="mb-6 justify-center" />
        <ErrorState title="Không tải được thông tin lớp" error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </CenteredScreen>
    );
  }

  if (!value) return <FirstClassScreen />;

  return <ClassContext value={value}>{children}</ClassContext>;
}

// ---------------------------------------------------------------------
// Màn hình tạo lớp đầu tiên
// ---------------------------------------------------------------------

type FormState = {
  name: string;
  grade: number;
  schoolYear: string;
  schoolName: string;
  teacherName: string;
  teacherPhone: string;
  hk1Start: string;
  hk1End: string;
  hk2Start: string;
  hk2End: string;
};

const GRADE_OPTIONS = [6, 7, 8, 9].map((g) => ({ value: g, label: `Khối ${g}` }));

function FirstClassScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(() => {
    const schoolYear = defaultSchoolYear();
    return {
      name: '',
      grade: 6,
      schoolYear,
      schoolName: '',
      teacherName: '',
      teacherPhone: '',
      ...defaultSemesterDates(schoolYear),
    };
  });
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(key: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const onSchoolYearChange = (sy: string) => {
    setForm((f) => {
      const next = { ...f, schoolYear: sy };
      // nếu năm học hợp lệ và mốc học kì chưa bị sửa tay (vẫn là mặc định của năm cũ) → cập nhật mốc
      const oldDefaults = defaultSemesterDates(f.schoolYear);
      const untouched =
        f.hk1Start === oldDefaults.hk1Start && f.hk1End === oldDefaults.hk1End && f.hk2Start === oldDefaults.hk2Start && f.hk2End === oldDefaults.hk2End;
      if (/^\d{4}-\d{4}$/.test(sy) && untouched) Object.assign(next, defaultSemesterDates(sy));
      return next;
    });
    setErrors((e) => ({ ...e, schoolYear: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const parsed = classInputSchema.safeParse({ ...form, note: '' });
    if (!parsed.success) {
      const next: Partial<Record<keyof FormState, string>> = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0];
        if (typeof k === 'string' && !(k in next)) next[k as keyof FormState] = issue.message;
      }
      // kiểm tra thứ tự mốc thời gian
      if (!next.hk1End && form.hk1End < form.hk1Start) next.hk1End = 'Kết thúc HK I phải sau ngày bắt đầu';
      if (!next.hk2Start && form.hk2Start <= form.hk1End) next.hk2Start = 'HK II phải bắt đầu sau khi kết thúc HK I';
      if (!next.hk2End && form.hk2End < form.hk2Start) next.hk2End = 'Kết thúc HK II phải sau ngày bắt đầu';
      setErrors(next);
      return;
    }
    if (form.hk1End < form.hk1Start || form.hk2Start <= form.hk1End || form.hk2End < form.hk2Start) {
      setErrors({
        hk1End: form.hk1End < form.hk1Start ? 'Kết thúc HK I phải sau ngày bắt đầu' : undefined,
        hk2Start: form.hk2Start <= form.hk1End ? 'HK II phải bắt đầu sau khi kết thúc HK I' : undefined,
        hk2End: form.hk2End < form.hk2Start ? 'Kết thúc HK II phải sau ngày bắt đầu' : undefined,
      });
      return;
    }
    setSubmitting(true);
    try {
      const created = await ep.createClass(parsed.data);
      if (!created.isCurrent) {
        try {
          await ep.setCurrentClass(created.id);
        } catch {
          /* máy chủ có thể đã tự đặt lớp đầu tiên làm hiện tại */
        }
      }
      toast.success(`Đã tạo lớp ${created.name}`, { description: 'Tiếp theo: thêm học sinh và cấu hình môn học trong Cài đặt.' });
      await Promise.all([qc.invalidateQueries({ queryKey: keys.currentClass() }), qc.invalidateQueries({ queryKey: keys.classes() })]);
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CenteredScreen width="lg">
      <BrandMark className="mb-6 justify-center" />
      <Card padding="lg">
        <div className="mb-5 flex items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950" aria-hidden="true">
            <School className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold">Tạo lớp chủ nhiệm đầu tiên</h1>
            <p className="mt-1 text-sm text-fg-muted">
              Nhập thông tin lớp và mốc thời gian hai học kì. Bạn có thể chỉnh sửa sau trong mục Cài đặt.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Tên lớp"
              required
              placeholder="VD: 7A"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              error={errors.name}
              autoFocus
              maxLength={20}
            />
            <Select label="Khối" required options={GRADE_OPTIONS} value={form.grade} onValueChange={(v) => v !== '' && set('grade', v)} error={errors.grade} />
            <Input
              label="Năm học"
              required
              placeholder="2026-2027"
              value={form.schoolYear}
              onChange={(e) => onSchoolYearChange(e.target.value)}
              error={errors.schoolYear}
              inputMode="numeric"
            />
          </div>

          <Input label="Tên trường" placeholder="VD: Trường THCS Nguyễn Du" value={form.schoolName} onChange={(e) => set('schoolName', e.target.value)} error={errors.schoolName} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Giáo viên chủ nhiệm" value={form.teacherName} onChange={(e) => set('teacherName', e.target.value)} error={errors.teacherName} />
            <Input
              label="Số điện thoại GVCN"
              type="tel"
              placeholder="0912 345 678"
              value={form.teacherPhone}
              onChange={(e) => set('teacherPhone', e.target.value)}
              error={errors.teacherPhone}
            />
          </div>

          <fieldset className="rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-medium">Mốc thời gian học kì</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DateInput label="Bắt đầu HK I" required value={form.hk1Start} onValueChange={(v) => set('hk1Start', v ?? '')} error={errors.hk1Start} />
              <DateInput label="Kết thúc HK I" required value={form.hk1End} onValueChange={(v) => set('hk1End', v ?? '')} error={errors.hk1End} />
              <DateInput label="Bắt đầu HK II" required value={form.hk2Start} onValueChange={(v) => set('hk2Start', v ?? '')} error={errors.hk2Start} />
              <DateInput label="Kết thúc HK II" required value={form.hk2End} onValueChange={(v) => set('hk2End', v ?? '')} error={errors.hk2End} />
            </div>
            <p className="mt-3 text-xs text-fg-muted">Học kì hiện tại được xác định tự động theo ngày hôm nay so với mốc kết thúc HK I.</p>
          </fieldset>

          {submitError && (
            <Callout tone="danger" title="Không tạo được lớp" compact>
              {submitError}
            </Callout>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="submit" loading={submitting} size="lg">
              Tạo lớp và bắt đầu
            </Button>
          </div>
        </form>
      </Card>
      <p className="mt-4 text-center text-xs text-fg-subtle">Dữ liệu được lưu cục bộ trên máy này (SQLite).</p>
    </CenteredScreen>
  );
}
