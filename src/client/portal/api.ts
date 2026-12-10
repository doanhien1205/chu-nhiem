/**
 * API + hook riêng cho cổng phụ huynh (`/phu-huynh`, API `/api/portal/*` – docs/DESIGN.md mục 9.5).
 *
 * Cổng có phiên đăng nhập riêng (cookie `cn_portal`), KHÔNG dùng chung với phiên GVCN, nên mọi lời gọi
 * đều đặt `silent401: true` để 401 ở cổng không phát sự kiện `auth:required` (sự kiện đó buộc GVCN đăng nhập lại).
 * Cài đặt cổng phía GVCN (`/portal-settings`) nằm ở `../api/endpoints.ts`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import type * as S from '../../shared/schemas';
import type { Announcement, ContactLog, LeaveRequest, PortalOverview, PortalSession } from '../../shared/types';
import { api, isApiClientError, type ApiInit } from '../api/http';

// ---------- Kiểu body (dạng *input* của zod) ----------
export type PortalLoginBody = z.input<typeof S.portalLoginSchema>;
export type PortalLeaveRequestBody = z.input<typeof S.portalLeaveRequestSchema>;
export type PortalFeedbackBody = z.input<typeof S.portalFeedbackSchema>;

/** Mã lỗi máy chủ trả khi GVCN chưa bật cổng (HTTP 403). */
export const PORTAL_DISABLED_CODE = 'portal_disabled';

/** `true` nếu lỗi là "GVCN chưa bật cổng phụ huynh" (403 `portal_disabled`). */
export function isPortalDisabledError(e: unknown): boolean {
  return isApiClientError(e) && e.status === 403 && e.code === PORTAL_DISABLED_CODE;
}

/** Gọi API cổng: như `api()` nhưng không phát `auth:required` khi 401. */
function portalApi<T>(path: string, init?: ApiInit): Promise<T> {
  return api<T>(path, { ...init, silent401: true });
}

// ---------- Endpoint ----------
/** Đăng nhập bằng mã học sinh + SĐT phụ huynh; sai → 401 chung chung; quá 5 lần/15 phút → 429. */
export const portalLogin = (body: PortalLoginBody) => portalApi<PortalSession>('/portal/login', { method: 'POST', json: body });
export const portalLogout = () => portalApi<void>('/portal/logout', { method: 'POST' });
/** Phiên hiện tại; 401 nếu chưa đăng nhập (hook `usePortalSession` chuyển 401 thành `null`). */
export const portalMe = () => portalApi<PortalSession>('/portal/me');
/** Tổng quan: chỉ điền các phần GVCN cho phép chia sẻ. */
export const portalOverview = () => portalApi<PortalOverview>('/portal/overview');
export const portalAnnouncements = () => portalApi<Announcement[]>('/portal/announcements');
export const portalLeaveRequests = () => portalApi<LeaveRequest[]>('/portal/leave-requests');
/** Gửi đơn xin phép → trạng thái `cho_duyet`, nguồn `portal`. */
export const createPortalLeaveRequest = (body: PortalLeaveRequestBody) =>
  portalApi<LeaveRequest>('/portal/leave-requests', { method: 'POST', json: body });
/** Góp ý / phản ánh → nhật ký liên lạc kênh `cong_phu_huynh`, chiều `ph_den_gvcn`. */
export const portalFeedback = (body: PortalFeedbackBody) => portalApi<ContactLog>('/portal/feedback', { method: 'POST', json: body });

// ---------- Khoá truy vấn ----------
export const portalKeys = {
  all: () => ['portal'] as const,
  me: () => ['portal', 'me'] as const,
  overview: () => ['portal', 'overview'] as const,
  announcements: () => ['portal', 'announcements'] as const,
  leaveRequests: () => ['portal', 'leave-requests'] as const,
} as const;

// ---------- Hook truy vấn ----------
/** Phiên phụ huynh hiện tại; `data === null` = chưa đăng nhập (401 được nuốt, không ném lỗi). */
export function usePortalSession() {
  return useQuery({
    queryKey: portalKeys.me(),
    queryFn: async (): Promise<PortalSession | null> => {
      try {
        return await portalMe();
      } catch (e) {
        if (isApiClientError(e) && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function usePortalOverview(enabled = true) {
  return useQuery({ queryKey: portalKeys.overview(), queryFn: portalOverview, enabled, staleTime: 60_000 });
}

export function usePortalAnnouncements(enabled = true) {
  return useQuery({ queryKey: portalKeys.announcements(), queryFn: portalAnnouncements, enabled });
}

export function usePortalLeaveRequests(enabled = true) {
  return useQuery({ queryKey: portalKeys.leaveRequests(), queryFn: portalLeaveRequests, enabled });
}

// ---------- Hook mutation ----------
export function usePortalLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PortalLoginBody) => portalLogin(body),
    onSuccess: async (session) => {
      qc.setQueryData<PortalSession | null>(portalKeys.me(), session);
      // dữ liệu tải trước khi đăng nhập (nếu có) là lỗi 401 → tải lại mọi thứ của cổng trừ phiên
      await qc.invalidateQueries({ queryKey: portalKeys.all(), predicate: (q) => q.queryKey[1] !== 'me' });
    },
  });
}

export function usePortalLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portalLogout,
    onSettled: () => {
      qc.removeQueries({ queryKey: portalKeys.all() });
      qc.setQueryData<PortalSession | null>(portalKeys.me(), null);
    },
  });
}

export function useCreatePortalLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: PortalLeaveRequestBody) => createPortalLeaveRequest(body),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: portalKeys.leaveRequests() }),
        qc.invalidateQueries({ queryKey: portalKeys.overview() }),
      ]),
  });
}

export function usePortalFeedback() {
  return useMutation({ mutationFn: (body: PortalFeedbackBody) => portalFeedback(body) });
}
