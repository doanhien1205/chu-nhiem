import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ArrowDownAZ, Download, Pencil, Phone, Plus, Trash2, Upload, Users } from 'lucide-react';
import type { Student, StudentStatus, StudentWithGuardians } from '../../shared/types';
import { GENDER_LABEL, GUARDIAN_RELATION_LABEL, STUDENT_STATUS_LABEL } from '../../shared/labels';
import * as ep from '../api/endpoints';
import { useCurrentClass, useDeleteStudent, useStudents } from '../api/hooks';
import { downloadBlob, errorMessage } from '../api/http';
import { keys } from '../api/keys';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/Callout';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { Select, type SelectOption } from '../components/ui/Select';
import { Skeleton } from '../components/ui/Skeleton';
import { DataTable, type Column } from '../components/ui/Table';
import { useToast } from '../components/ui/Toast';
import { Tooltip } from '../components/ui/Tooltip';
import { formatDate, formatPhone, matchesSearch, normalizePhone } from '../lib/format';
import { DETAIL_PREFETCH_LIMIT, safeFilePart, useReorderStudentsByName, useStudentDetailsMap } from './students/api';
import { StudentFormModal } from './students/StudentFormModal';
import { StudentImportModal } from './students/StudentImportModal';
import { telLink } from './students/StudentInfoTab';
import { StudentStatusBadge } from './students/StudentStatusBadge';

type StatusFilter = StudentStatus | 'all';

const STATUS_OPTIONS: ReadonlyArray<SelectOption<StatusFilter>> = [
  { value: 'active', label: STUDENT_STATUS_LABEL.active },
  { value: 'transferred_out', label: STUDENT_STATUS_LABEL.transferred_out },
  { value: 'dropped', label: STUDENT_STATUS_LABEL.dropped },
  { value: 'all', label: 'Tất cả' },
];

/** Lọc client-side không dấu theo họ tên / mã HS / tên phụ huynh; chuỗi toàn số (≥ 3 chữ số) → tìm theo SĐT phụ huynh. */
function filterStudents(list: ReadonlyArray<Student>, query: string, details: Map<number, StudentWithGuardians>): Student[] {
  const needle = query.trim();
  if (!needle) return [...list];
  const digits = needle.replace(/\D/g, '');
  const byPhone = digits.length >= 3 && digits.length === needle.replace(/[\s.\-()+]/g, '').length;
  return list.filter((s) => {
    const d = details.get(s.id);
    const text = [s.fullName, s.code, ...(d?.guardians.map((g) => g.name) ?? [])].join(' | ');
    if (matchesSearch(text, needle)) return true;
    if (byPhone && d) return d.guardians.some((g) => normalizePhone(g.phone).includes(digits) || normalizePhone(g.zaloPhone).includes(digits));
    return false;
  });
}

const dash = <span className="text-fg-subtle">—</span>;

export function StudentsPage() {
  const { classId, classInfo } = useCurrentClass();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<StatusFilter>('active');
  const [query, setQuery] = useState('');
  // 'all' → không gửi `status` (máy chủ chỉ nhận active/transferred_out/dropped)
  const students = useStudents(classId, status === 'all' ? {} : { status });
  const details = useStudentDetailsMap(students.data);
  const del = useDeleteStudent(classId);
  const reorder = useReorderStudentsByName(classId);
  const [form, setForm] = useState<{ open: boolean; studentId: number | null }>({ open: false, studentId: null });
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [exporting, setExporting] = useState(false);

  const list = students.data ?? [];
  const rows = filterStudents(list, query, details.map);
  const counts = {
    total: list.length,
    nam: list.filter((s) => s.gender === 'nam').length,
    nu: list.filter((s) => s.gender === 'nu').length,
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const blob = await ep.exportStudents(classId);
      downloadBlob(blob, `DanhSach_${safeFilePart(classInfo.name)}.xlsx`);
      toast.success('Đã xuất danh sách học sinh', { description: 'Tệp chứa số điện thoại phụ huynh – hãy bảo mật khi chia sẻ.' });
    } catch (e) {
      toast.error('Không xuất được Excel', { description: errorMessage(e) });
    } finally {
      setExporting(false);
    }
  };

  const onReorder = async () => {
    try {
      const n = await reorder.mutateAsync();
      toast.success(`Đã sắp xếp ${n} học sinh theo tên`);
    } catch (e) {
      toast.error('Không sắp xếp được', { description: errorMessage(e) });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await del.mutateAsync(deleting.id);
      qc.removeQueries({ queryKey: keys.student(deleting.id) });
      toast.success(`Đã xoá học sinh ${deleting.fullName}`);
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được học sinh', { description: errorMessage(e) });
    }
  };

  const primaryGuardian = (s: Student) => {
    const d = details.map.get(s.id);
    if (!d) return undefined;
    return d.guardians.find((g) => g.isPrimary) ?? d.guardians[0] ?? null;
  };

  const columns: ReadonlyArray<Column<Student>> = [
    { key: 'stt', header: 'STT', align: 'center', width: 52, className: 'text-fg-muted tabular-nums', cell: (_r, i) => i + 1 },
    { key: 'code', header: 'Mã HS', nowrap: true, cell: (r) => <span className="font-mono text-xs">{r.code || '—'}</span> },
    {
      key: 'fullName',
      header: 'Họ và tên',
      cell: (r) => (
        <Link to={`/hoc-sinh/${r.id}`} className="font-medium text-fg no-underline hover:text-brand-600 hover:underline">
          {r.fullName}
        </Link>
      ),
    },
    { key: 'dob', header: 'Ngày sinh', nowrap: true, hideBelow: 'md', className: 'tabular-nums', cell: (r) => (r.dob ? formatDate(r.dob) : dash) },
    { key: 'gender', header: 'Giới tính', hideBelow: 'sm', cell: (r) => GENDER_LABEL[r.gender] },
    {
      key: 'guardian',
      header: 'Phụ huynh chính',
      hideBelow: 'lg',
      cell: (r, i) => {
        const g = primaryGuardian(r);
        if (g === undefined) return details.loading && i < DETAIL_PREFETCH_LIMIT ? <Skeleton className="h-3.5 w-28" /> : dash;
        if (g === null) return <span className="text-fg-subtle">Chưa có</span>;
        return (
          <span>
            {g.name} <span className="text-fg-muted">– {GUARDIAN_RELATION_LABEL[g.relation]}</span>
          </span>
        );
      },
    },
    {
      key: 'phone',
      header: 'SĐT phụ huynh',
      nowrap: true,
      hideBelow: 'md',
      cell: (r, i) => {
        const g = primaryGuardian(r);
        if (g === undefined) return details.loading && i < DETAIL_PREFETCH_LIMIT ? <Skeleton className="h-3.5 w-24" /> : dash;
        if (!g?.phone) return dash;
        const tel = telLink(g.phone);
        return tel ? (
          <a href={tel} className="inline-flex items-center gap-1 tabular-nums no-underline hover:underline">
            <Phone className="size-3.5" aria-hidden="true" />
            {formatPhone(g.phone)}
          </a>
        ) : (
          <span className="tabular-nums">{g.phone}</span>
        );
      },
    },
    { key: 'status', header: 'Trạng thái', nowrap: true, cell: (r) => <StudentStatusBadge status={r.status} size="sm" /> },
    {
      key: 'note',
      header: 'Ghi chú',
      hideBelow: 'lg',
      cell: (r) =>
        r.note ? (
          <span className="block max-w-[14rem] truncate text-fg-muted" title={r.note}>
            {r.note}
          </span>
        ) : (
          ''
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      align: 'right',
      nowrap: true,
      cell: (r) => (
        <span className="inline-flex items-center gap-1">
          <Tooltip content="Sửa">
            <Button variant="ghost" size="icon-sm" aria-label={`Sửa ${r.fullName}`} onClick={() => setForm({ open: true, studentId: r.id })}>
              <Pencil />
            </Button>
          </Tooltip>
          <Tooltip content="Xoá">
            <Button variant="ghost" size="icon-sm" className="text-danger-600 hover:text-danger-700" aria-label={`Xoá ${r.fullName}`} onClick={() => setDeleting(r)}>
              <Trash2 />
            </Button>
          </Tooltip>
        </span>
      ),
    },
  ];

  const noStudents = !students.isPending && list.length === 0;

  return (
    <>
      <PageHeader
        title="Học sinh"
        description={`Danh sách học sinh lớp ${classInfo.name} · năm học ${classInfo.schoolYear}`}
        actions={
          <>
            <Button variant="secondary" leftIcon={<Upload />} onClick={() => setImportOpen(true)}>
              Nhập Excel
            </Button>
            <Button variant="secondary" leftIcon={<Download />} onClick={() => void onExport()} loading={exporting} disabled={noStudents}>
              Xuất Excel
            </Button>
            <Button leftIcon={<Plus />} onClick={() => setForm({ open: true, studentId: null })}>
              Thêm học sinh
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={query}
            onValueChange={setQuery}
            placeholder="Tìm theo tên, mã HS, tên hoặc SĐT phụ huynh…"
            className="w-full sm:w-80"
            aria-label="Tìm học sinh"
          />
          <div className="w-44">
            <Select options={STATUS_OPTIONS} value={status} onValueChange={(v) => v !== '' && setStatus(v)} aria-label="Lọc theo trạng thái" />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-fg-muted sm:ml-auto">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Users className="size-4" aria-hidden="true" />
              Sĩ số <span className="font-semibold text-fg">{counts.total}</span>
              <span aria-hidden="true">·</span> Nam {counts.nam} <span aria-hidden="true">·</span> Nữ {counts.nu}
              {query.trim() && (
                <span className="text-fg-subtle">
                  {' '}
                  (hiển thị {rows.length})
                </span>
              )}
            </span>
            <Tooltip content="Đánh lại STT theo tên (a→z), áp dụng cho cả lớp">
              <Button variant="ghost" size="sm" leftIcon={<ArrowDownAZ />} onClick={() => void onReorder()} loading={reorder.isPending} disabled={counts.total < 2}>
                Sắp xếp theo tên
              </Button>
            </Tooltip>
          </div>
        </div>
      </PageHeader>

      {students.isError ? (
        <ErrorState error={students.error} title="Không tải được danh sách học sinh" onRetry={() => void students.refetch()} retrying={students.isFetching} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          loading={students.isPending}
          skeletonRows={8}
          caption={`Danh sách học sinh lớp ${classInfo.name}`}
          emptyIcon={<Users />}
          emptyTitle={list.length === 0 ? (status === 'active' ? 'Lớp chưa có học sinh' : `Không có học sinh ở trạng thái "${status === 'all' ? 'Tất cả' : STUDENT_STATUS_LABEL[status]}"`) : 'Không tìm thấy học sinh phù hợp'}
          emptyDescription={list.length === 0 && status === 'active' ? 'Thêm từng học sinh hoặc nhập cả danh sách từ tệp Excel.' : query ? 'Thử từ khoá khác hoặc xoá bộ lọc.' : undefined}
          emptyAction={
            list.length === 0 && status === 'active' ? (
              <>
                <Button size="sm" leftIcon={<Plus />} onClick={() => setForm({ open: true, studentId: null })}>
                  Thêm học sinh
                </Button>
                <Button size="sm" variant="secondary" leftIcon={<Upload />} onClick={() => setImportOpen(true)}>
                  Nhập Excel
                </Button>
              </>
            ) : query ? (
              <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                Xoá tìm kiếm
              </Button>
            ) : undefined
          }
        />
      )}

      <StudentFormModal open={form.open} onClose={() => setForm((f) => ({ ...f, open: false }))} classId={classId} studentId={form.studentId} />
      <StudentImportModal open={importOpen} onClose={() => setImportOpen(false)} classId={classId} />
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá học sinh?"
        description={
          deleting
            ? `Xoá ${deleting.fullName} (${deleting.code}) cùng toàn bộ phụ huynh, điểm, vi phạm, điểm danh và tin nhắn liên quan. Không thể hoàn tác.`
            : undefined
        }
        confirmLabel="Xoá học sinh"
        loading={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        <p className="text-fg-muted">Nếu học sinh chuyển trường hoặc thôi học, hãy đổi trạng thái thay vì xoá để giữ lại hồ sơ.</p>
      </ConfirmDialog>
    </>
  );
}
