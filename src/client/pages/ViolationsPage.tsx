import { useSearchParams } from 'react-router';
import { Award, ClipboardPen, ListChecks, Tags, Trophy } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { CommendationsTab } from './violations/CommendationsTab';
import { ListTab } from './violations/ListTab';
import { RecordTab } from './violations/RecordTab';
import { ViolationTypesTab } from './violations/ViolationTypesTab';
import { WeeklyTab } from './violations/WeeklyTab';

type TabKey = 'ghi-nhan' | 'danh-sach' | 'thi-dua' | 'khen-thuong' | 'danh-muc';

const TABS: ReadonlyArray<TabItem<TabKey>> = [
  { value: 'ghi-nhan', label: 'Ghi nhận', icon: <ClipboardPen /> },
  { value: 'danh-sach', label: 'Danh sách', icon: <ListChecks /> },
  { value: 'thi-dua', label: 'Thi đua tuần', icon: <Trophy /> },
  { value: 'khen-thuong', label: 'Khen thưởng', icon: <Award /> },
  { value: 'danh-muc', label: 'Danh mục lỗi', icon: <Tags /> },
];

const ID_PREFIX = 'vi-pham';

function isTabKey(v: string | null): v is TabKey {
  return TABS.some((t) => t.value === v);
}

/** Trang Vi phạm & kỷ luật – tab lưu trong ?tab= để chia sẻ/điều hướng được. */
export function ViolationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get('tab');
  const tab: TabKey = isTabKey(raw) ? raw : 'ghi-nhan';
  const setTab = (next: TabKey) =>
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        sp.set('tab', next);
        return sp;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader title="Vi phạm & kỷ luật" description="Ghi nhận vi phạm, biện pháp kỷ luật theo TT19/2025, khen thưởng, danh mục lỗi và bảng thi đua tuần.">
        <Tabs items={TABS} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục vi phạm & kỷ luật" />
      </PageHeader>
      <TabPanel idPrefix={ID_PREFIX} value="ghi-nhan" active={tab === 'ghi-nhan'}>
        <RecordTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="danh-sach" active={tab === 'danh-sach'}>
        <ListTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="thi-dua" active={tab === 'thi-dua'}>
        <WeeklyTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="khen-thuong" active={tab === 'khen-thuong'}>
        <CommendationsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="danh-muc" active={tab === 'danh-muc'}>
        <ViolationTypesTab />
      </TabPanel>
    </>
  );
}
