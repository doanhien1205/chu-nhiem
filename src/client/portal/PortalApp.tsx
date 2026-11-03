import { Navigate, Route, Routes } from 'react-router';
import { Construction, GraduationCap } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';

/** Tiền tố đường dẫn của cổng (App.tsx dựa vào đây để không đi qua AuthGate/ClassProvider). */
export const PORTAL_BASE = '/phu-huynh';

/**
 * Cổng phụ huynh (`/phu-huynh/*`, docs/DESIGN.md mục 9.5): layout tối giản cho điện thoại, KHÔNG dùng AppShell,
 * phiên đăng nhập riêng (cookie `cn_portal`, hook ở `./api.ts`). Nội dung các màn hình (đăng nhập, tổng quan,
 * chỗ ngồi, điểm, chuyên cần, quỹ, thông báo, xin phép, góp ý) sẽ được bổ sung; hiện là khung giữ chỗ.
 */
export function PortalApp() {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-sunken">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-4">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white" aria-hidden="true">
          <GraduationCap className="size-4.5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold leading-tight text-fg">Cổng phụ huynh</span>
          <span className="block truncate text-[11px] leading-tight text-fg-muted">Sổ chủ nhiệm · THCS</span>
        </span>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 p-4">
        <Routes>
          <Route path={`${PORTAL_BASE}/*`} element={<PortalPlaceholder />} />
          <Route path="*" element={<Navigate to={PORTAL_BASE} replace />} />
        </Routes>
      </main>
    </div>
  );
}

function PortalPlaceholder() {
  return (
    <Card flush>
      <EmptyState
        icon={<Construction />}
        title="Cổng phụ huynh – đang phát triển"
        description="Phụ huynh sẽ đăng nhập bằng mã học sinh và số điện thoại để xem chỗ ngồi, điểm, chuyên cần, quỹ lớp, thông báo, gửi đơn xin phép và góp ý."
        size="lg"
      />
    </Card>
  );
}
