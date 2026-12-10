/**
 * Hook/hàm gọi API riêng cho các trang Học sinh (bổ sung cho src/client/api/hooks.ts – không sửa api/*).
 * Dùng trực tiếp `useQueries`/`useMutation` với `keys.*` và `ep.*`.
 */
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import type { Student, StudentWithGuardians } from '../../../shared/types';
import * as ep from '../../api/endpoints';
import { api } from '../../api/http';
import { keys } from '../../api/keys';
import { compareVietnameseNames } from '../../lib/format';

/**
 * PUT /students/:id – máy chủ nhận partial của `studentWithGuardiansInputSchema` (có `guardians`,
 * thay toàn bộ phụ huynh khi gửi kèm). `ep.updateStudent` chỉ khai báo `StudentBody` nên gọi `api()` trực tiếp.
 */
export function updateStudentWithGuardians(id: number, body: Partial<ep.StudentWithGuardiansBody>): Promise<StudentWithGuardians> {
  return api<StudentWithGuardians>(`/students/${id}`, { method: 'PUT', json: body });
}

/** Số học sinh tối đa được tải chi tiết (kèm phụ huynh) cho bảng danh sách. */
export const DETAIL_PREFETCH_LIMIT = 60;

export interface StudentDetailsMap {
  map: Map<number, StudentWithGuardians>;
  /** còn học sinh nào đang tải chi tiết */
  loading: boolean;
}

/**
 * Tải chi tiết (kèm phụ huynh) của tối đa 60 học sinh đầu danh sách bằng `useQueries`
 * (mỗi học sinh một GET /students/:id, cache theo `keys.student(id)` – trang hồ sơ dùng lại được).
 * Dùng cho cột "Phụ huynh chính / SĐT" và tìm kiếm theo SĐT phụ huynh.
 */
export function useStudentDetailsMap(students: ReadonlyArray<Student> | undefined): StudentDetailsMap {
  const ids = (students ?? []).slice(0, DETAIL_PREFETCH_LIMIT).map((s) => s.id);
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: keys.student(id),
      queryFn: () => ep.getStudent(id),
      staleTime: 60_000,
    })),
  });
  const map = new Map<number, StudentWithGuardians>();
  results.forEach((r, i) => {
    const id = ids[i];
    if (id !== undefined && r.data) map.set(id, r.data);
  });
  return { map, loading: results.some((r) => r.isPending) };
}

/** Tạo mới (id = null) hoặc cập nhật học sinh kèm danh sách phụ huynh; huỷ cache danh sách + hồ sơ. */
export function useSaveStudent(classId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number | null; body: ep.StudentWithGuardiansBody }) =>
      id === null ? ep.createStudent(classId, body) : updateStudentWithGuardians(id, body),
    onSuccess: async (saved) => {
      qc.setQueryData(keys.student(saved.id), saved);
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.studentsScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.student(saved.id) }),
      ]);
    },
  });
}

/** Sắp xếp lại thứ tự toàn bộ học sinh của lớp theo tên tiếng Việt (tên trước, họ đệm sau). */
export function useReorderStudentsByName(classId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<number> => {
      const all = await ep.getStudents(classId);
      const ids = [...all].sort((a, b) => compareVietnameseNames(a.fullName, b.fullName)).map((s) => s.id);
      if (ids.length === 0) return 0;
      await ep.reorderStudents(classId, ids);
      return ids.length;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.studentsScope(classId) }),
  });
}

/** Thêm / sửa / xoá một phụ huynh của học sinh (trang hồ sơ). */
export function useGuardianMutations(classId: number, studentId: number) {
  const qc = useQueryClient();
  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.student(studentId) }),
      qc.invalidateQueries({ queryKey: keys.studentsScope(classId) }),
    ]);
  const create = useMutation({
    mutationFn: (body: ep.GuardianBody) => ep.createGuardian(studentId, body),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.GuardianBody> }) => ep.updateGuardian(id, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => ep.deleteGuardian(id),
    onSuccess: invalidate,
  });
  return { create, update, remove };
}

/** Chuyển danh sách lỗi zod thành map `đường.dẫn → thông điệp` (chỉ giữ lỗi đầu tiên của mỗi trường). */
export function zodIssuesToMap(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

/** Tên tệp an toàn (bỏ ký tự cấm của hệ thống tệp). */
export function safeFilePart(s: string): string {
  return s.trim().replace(/[\s/\\:*?"<>|]+/g, '_') || 'Lop';
}
