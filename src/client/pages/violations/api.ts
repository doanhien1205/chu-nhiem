/**
 * Hook/endpoint bổ sung cho trang Vi phạm & kỷ luật (chưa có trong src/client/api/hooks.ts).
 * Dùng trực tiếp `ep.*`/`keys.*`; endpoint gợi ý biện pháp chưa có trong endpoints.ts nên gọi bằng `api()` thô.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Measure, Severity } from '../../../shared/types';
import * as ep from '../../api/endpoints';
import { useInvalidate } from '../../api/hooks';
import { api } from '../../api/http';
import { keys } from '../../api/keys';

/** POST /classes/:classId/violations/suggest-measure */
export interface SuggestMeasureResponse {
  measure: Measure;
  reason: string;
  legalBasis: string;
}

export interface SuggestMeasureBody {
  studentId: number;
  severity: Severity;
  date: string;
  /** vi phạm đang sửa – máy chủ bỏ qua khi xét lịch sử */
  excludeId?: number;
}

/** Gợi ý biện pháp kỷ luật theo TT19/2025 Điều 15 (máy chủ xét các biện pháp trước đó của học sinh). */
export function suggestMeasure(classId: number, body: SuggestMeasureBody): Promise<SuggestMeasureResponse> {
  return api<SuggestMeasureResponse>(`/classes/${classId}/violations/suggest-measure`, { method: 'POST', json: body });
}

// ---------- Vi phạm ----------
export function useCreateViolationsBulk(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (body: ep.ViolationBulkBody) => ep.createViolationsBulk(classId, body),
    onSuccess: () => inv.discipline(classId),
  });
}

export function useUpdateViolation(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.ViolationBody> }) => ep.updateViolation(id, body),
    onSuccess: () => inv.discipline(classId),
  });
}

export function useDeleteViolation(classId: number) {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => ep.deleteViolation(id),
    onSuccess: () => inv.discipline(classId),
  });
}

// ---------- Khen thưởng ----------
function useInvalidateCommendations(classId: number) {
  const qc = useQueryClient();
  const inv = useInvalidate();
  return () => Promise.all([qc.invalidateQueries({ queryKey: keys.commendations(classId) }), inv.discipline(classId)]);
}

export function useCreateCommendation(classId: number) {
  const invalidate = useInvalidateCommendations(classId);
  return useMutation({
    mutationFn: (body: ep.CommendationBody) => ep.createCommendation(classId, body),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateCommendation(classId: number) {
  const invalidate = useInvalidateCommendations(classId);
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.CommendationBody> }) => ep.updateCommendation(id, body),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteCommendation(classId: number) {
  const invalidate = useInvalidateCommendations(classId);
  return useMutation({
    mutationFn: (id: number) => ep.deleteCommendation(id),
    onSuccess: () => invalidate(),
  });
}

// ---------- Danh mục lỗi ----------
function useInvalidateViolationTypes() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.violationTypesScope() });
}

export function useCreateViolationType() {
  const invalidate = useInvalidateViolationTypes();
  return useMutation({
    mutationFn: (body: ep.ViolationTypeBody) => ep.createViolationType(body),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateViolationType() {
  const invalidate = useInvalidateViolationTypes();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ep.ViolationTypeBody> }) => ep.updateViolationType(id, body),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteViolationType() {
  const invalidate = useInvalidateViolationTypes();
  return useMutation({
    mutationFn: (id: number) => ep.deleteViolationType(id),
    onSuccess: () => invalidate(),
  });
}

export function useApplyDefaultViolationTypes() {
  const invalidate = useInvalidateViolationTypes();
  return useMutation({
    mutationFn: (classId: number) => ep.applyDefaultViolationTypes(classId),
    onSuccess: () => invalidate(),
  });
}
