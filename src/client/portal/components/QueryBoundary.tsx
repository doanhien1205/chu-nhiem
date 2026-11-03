import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { EyeOff, ShieldOff } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/Callout';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { isPortalDisabledError } from '../api';
import { isSessionExpiredError, useSessionGuard } from './useSessionGuard';

export interface QueryBoundaryProps<T> {
  query: UseQueryResult<T>;
  /** Khung xương hiển thị khi đang tải lần đầu (mặc định: 3 thẻ xám) */
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}

/**
 * Bọc một truy vấn của cổng: skeleton khi tải, ErrorState + thử lại khi lỗi mạng,
 * màn "GVCN chưa bật cổng" khi 403 `portal_disabled`, và tự xử lý 401 (về trang đăng nhập).
 */
export function QueryBoundary<T>({ query, skeleton, children }: QueryBoundaryProps<T>) {
  useSessionGuard(query.error);
  if (query.isPending) return <>{skeleton ?? <PortalSkeleton />}</>;
  if (query.isError) {
    if (isPortalDisabledError(query.error)) return <PortalDisabled />;
    // 401: useSessionGuard đã đặt phiên null → RequireSession chuyển trang; giữ skeleton trong lúc đó
    if (isSessionExpiredError(query.error)) return <>{skeleton ?? <PortalSkeleton />}</>;
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  return <>{children(query.data)}</>;
}

/** Khung xương mặc định cho các trang của cổng. */
export function PortalSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">Đang tải dữ liệu…</span>
      {Array.from({ length: cards }, (_, i) => (
        <Card key={i} padding="md">
          <Skeleton className="mb-3 h-4 w-32" />
          <Skeleton className="mb-2 h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
        </Card>
      ))}
    </div>
  );
}

/** Màn hình "GVCN chưa bật cổng phụ huynh" (403 `portal_disabled`). */
export function PortalDisabled() {
  return (
    <Card flush>
      <EmptyState
        icon={<ShieldOff />}
        title="GVCN chưa bật cổng phụ huynh"
        description="Cổng tra cứu đang tạm đóng. Vui lòng liên hệ giáo viên chủ nhiệm hoặc quay lại sau."
        size="lg"
      />
    </Card>
  );
}

/** Mục bị GVCN tắt chia sẻ trên cổng. */
export function FeatureHidden({ what }: { what: string }) {
  return (
    <Card flush>
      <EmptyState icon={<EyeOff />} title={`GVCN chưa chia sẻ ${what}`} description="Mục này hiện chưa được mở trên cổng phụ huynh." />
    </Card>
  );
}
