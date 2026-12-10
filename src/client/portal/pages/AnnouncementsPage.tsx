import { Bell } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { usePortalAnnouncements, usePortalOverview } from '../api';
import { AnnouncementItem } from '../components/AnnouncementItem';
import { PortalPage } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';

export function AnnouncementsPage() {
  const overview = usePortalOverview();
  const q = usePortalAnnouncements();
  const hidden = overview.data && !overview.data.settings.showAnnouncements;
  return (
    <PortalPage title="Thông báo của lớp" icon={<Bell />} description="Thông báo ghim hiển thị trước">
      {hidden ? (
        <FeatureHidden what="thông báo" />
      ) : (
        <QueryBoundary query={q}>
          {(list) => {
            if (list.length === 0) {
              return (
                <Card flush>
                  <EmptyState icon={<Bell />} title="Chưa có thông báo" description="Thông báo mới của GVCN sẽ hiện ở đây." />
                </Card>
              );
            }
            const sorted = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));
            return (
              <Card className="divide-y divide-border py-1">
                {sorted.map((a, i) => (
                  <AnnouncementItem key={a.id} announcement={a} defaultOpen={i === 0} />
                ))}
              </Card>
            );
          }}
        </QueryBoundary>
      )}
    </PortalPage>
  );
}
