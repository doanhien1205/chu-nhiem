import { useState } from 'react';
import { Armchair, Box, LayoutGrid } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { formatDateTime } from '../../lib/format';
import { usePortalOverview } from '../api';
import { PortalPage } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';
import { SeatingMini, describeMySeat } from '../components/SeatingMini';
import { PortalSeatingView } from '../PortalSeatingView';

type View = '3d' | '2d';

export function SeatingPage() {
  const q = usePortalOverview();
  const [view, setView] = useState<View>('3d');
  return (
    <PortalPage title="Chỗ ngồi của con" icon={<Armchair />} description="Sơ đồ lớp – bạn cùng lớp được ẩn tên">
      <QueryBoundary query={q}>
        {(data) => {
          if (!data.settings.showSeating) return <FeatureHidden what="sơ đồ chỗ ngồi" />;
          const seating = data.seating;
          if (!seating) {
            return (
              <Card flush>
                <EmptyState icon={<Armchair />} title="GVCN chưa chia sẻ sơ đồ" description="Khi GVCN xếp chỗ và chia sẻ sơ đồ lớp, chỗ ngồi của con sẽ hiện ở đây." />
              </Card>
            );
          }
          const where = describeMySeat(seating);
          return (
            <>
              <Card padding="md" className={cn(where ? 'border-brand-200 dark:border-brand-800' : '')}>
                <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">Vị trí</p>
                <p className="mt-0.5 text-lg font-semibold leading-snug">{where ?? 'Con chưa được xếp chỗ trong sơ đồ hiện tại'}</p>
                <p className="mt-1 text-sm text-fg-muted">
                  Hàng được đếm từ bảng xuống cuối lớp; bàn được đếm từ trái sang phải khi đứng ở cuối lớp nhìn lên bảng.
                </p>
              </Card>

              <div role="tablist" aria-label="Kiểu xem sơ đồ" className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1 ring-1 ring-border">
                {(
                  [
                    ['3d', 'Lớp học 3D', <Box key="i" className="size-4" aria-hidden="true" />],
                    ['2d', 'Sơ đồ phẳng', <LayoutGrid key="i" className="size-4" aria-hidden="true" />],
                  ] as const
                ).map(([key, label, icon]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={view === key}
                    onClick={() => setView(key)}
                    className={cn(
                      'inline-flex h-10 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors',
                      view === key ? 'bg-surface text-brand-700 shadow-xs dark:text-brand-300' : 'text-fg-muted hover:text-fg',
                    )}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>

              {/* Giữ 3D luôn được gắn (chỉ ẩn) để không huỷ/tạo lại ngữ cảnh WebGL mỗi lần đổi kiểu xem */}
              <div className={cn('overflow-hidden rounded-lg', view !== '3d' && 'hidden')}>
                <PortalSeatingView seating={seating} studentName={data.student.fullName} height={360} />
                <p className="mt-1.5 text-xs text-fg-muted">Kéo để xoay, chụm hai ngón để phóng to/thu nhỏ.</p>
              </div>
              {view === '2d' && <SeatingMini seating={seating} />}

              <p className="text-xs text-fg-subtle">
                {seating.layoutName} · Cập nhật {formatDateTime(seating.updatedAt)}
              </p>
            </>
          );
        }}
      </QueryBoundary>
    </PortalPage>
  );
}
