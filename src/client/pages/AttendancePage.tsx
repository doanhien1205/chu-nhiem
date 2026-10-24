import { useSearchParams } from 'react-router';
import { CalendarCheck, ChartColumn, History } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { DayTab } from './attendance/DayTab';
import { HistoryTab } from './attendance/HistoryTab';
import { SummaryTab } from './attendance/SummaryTab';

type TabKey = 'diem-danh' | 'tong-hop' | 'lich-su';

const TABS: ReadonlyArray<TabItem<TabKey>> = [
  { value: 'diem-danh', label: 'Điểm danh', icon: <CalendarCheck /> },
  { value: 'tong-hop', label: 'Tổng hợp', icon: <ChartColumn /> },
  { value: 'lich-su', label: 'Lịch sử', icon: <History /> },
];

const ID_PREFIX = 'chuyen-can';

function isTabKey(v: string | null): v is TabKey {
  return TABS.some((t) => t.value === v);
}

/** Trang Chuyên cần: điểm danh theo ngày, tổng hợp buổi nghỉ (tiến độ 45 buổi), lịch sử. */
export function AttendancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get('tab');
  const tab: TabKey = isTabKey(raw) ? raw : 'diem-danh';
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
      <PageHeader title="Chuyên cần" description="Điểm danh theo ngày (sáng/chiều), tổng hợp buổi nghỉ và tiến độ 45 buổi theo TT22/2021 Điều 12.">
        <Tabs items={TABS} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục chuyên cần" />
      </PageHeader>
      <TabPanel idPrefix={ID_PREFIX} value="diem-danh" active={tab === 'diem-danh'}>
        <DayTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="tong-hop" active={tab === 'tong-hop'}>
        <SummaryTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="lich-su" active={tab === 'lich-su'}>
        <HistoryTab />
      </TabPanel>
    </>
  );
}
