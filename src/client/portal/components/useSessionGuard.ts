import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isApiClientError } from '../../api/http';
import { useToast } from '../../components/ui/Toast';
import { portalKeys } from '../api';

/** `true` nếu lỗi là 401 của cổng (phiên phụ huynh hết hạn / chưa đăng nhập). */
export function isSessionExpiredError(e: unknown): boolean {
  return isApiClientError(e) && e.status === 401;
}

/** `true` nếu GVCN đã tắt riêng một mục (403 `portal_feature_disabled`). */
export function isFeatureDisabledError(e: unknown): boolean {
  return isApiClientError(e) && e.status === 403 && e.code === 'portal_feature_disabled';
}

/**
 * Khi một truy vấn/mutation của cổng trả 401 giữa chừng (cookie hết hạn 7 ngày, GVCN xoá phụ huynh…):
 * đặt phiên trong cache về `null` → `RequireSession` tự chuyển về trang đăng nhập (giữ `?next=`), kèm toast.
 */
export function useSessionGuard(error: unknown): void {
  const qc = useQueryClient();
  const toast = useToast();
  const notified = useRef(false);
  useEffect(() => {
    if (!isSessionExpiredError(error)) return;
    const current = qc.getQueryData(portalKeys.me());
    if (current === null) return; // đã xử lý
    qc.setQueryData(portalKeys.me(), null);
    qc.removeQueries({ queryKey: portalKeys.all(), predicate: (q) => q.queryKey[1] !== 'me' });
    if (!notified.current) {
      notified.current = true;
      toast.warning('Phiên đăng nhập đã hết hạn', { description: 'Vui lòng đăng nhập lại để tiếp tục.', id: 'portal-session-expired' });
    }
  }, [error, qc, toast]);
}
