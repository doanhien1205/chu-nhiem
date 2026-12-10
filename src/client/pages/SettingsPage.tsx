import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { Bell, BookOpen, Globe, History, MessageCircle, School, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { ActivityTab } from './settings/ActivityTab';
import { AlertsTab } from './settings/AlertsTab';
import { ClassTab } from './settings/ClassTab';
import { PortalTab } from './settings/PortalTab';
import { SecurityTab } from './settings/SecurityTab';
import { SubjectsTab } from './settings/SubjectsTab';
import { ZaloTab } from './settings/ZaloTab';
import { isSettingsTab, type SettingsTab } from './settings/shared';

const ID_PREFIX = 'settings';

/** Tab của trang (thêm "Cổng phụ huynh" và "Nhật ký hoạt động" ngoài các tab trong settings/shared.ts) */
type PageTab = SettingsTab | 'portal' | 'activity';
const isPageTab = (v: string | null): v is PageTab => isSettingsTab(v) || v === 'portal' || v === 'activity';

const ITEMS: TabItem<PageTab>[] = [
  { value: 'class', label: 'Lớp & năm học', icon: <School /> },
  { value: 'subjects', label: 'Môn học', icon: <BookOpen /> },
  { value: 'alerts', label: 'Cảnh báo & thi đua', icon: <Bell /> },
  { value: 'zalo', label: 'Zalo', icon: <MessageCircle /> },
  { value: 'portal', label: 'Cổng phụ huynh', icon: <Globe /> },
  { value: 'activity', label: 'Nhật ký hoạt động', icon: <History /> },
  { value: 'security', label: 'Bảo mật', icon: <ShieldCheck /> },
];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: PageTab = isPageTab(tabParam) ? tabParam : 'class';

  const setTab = useCallback(
    (next: PageTab) => {
      setSearchParams(
        (prev) => {
          const sp = new URLSearchParams(prev);
          if (next === 'class') sp.delete('tab');
          else sp.set('tab', next);
          return sp;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return (
    <>
      <PageHeader title="Cài đặt" description="Lớp/năm học, môn học, ngưỡng cảnh báo, thi đua, kênh Zalo, cổng phụ huynh, nhật ký hoạt động và mật khẩu.">
        <Tabs items={ITEMS} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục cài đặt" />
      </PageHeader>

      <TabPanel idPrefix={ID_PREFIX} value="class" active={tab === 'class'}>
        <ClassTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="subjects" active={tab === 'subjects'}>
        <SubjectsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="alerts" active={tab === 'alerts'}>
        <AlertsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="zalo" active={tab === 'zalo'}>
        <ZaloTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="portal" active={tab === 'portal'}>
        <PortalTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="activity" active={tab === 'activity'}>
        <ActivityTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="security" active={tab === 'security'}>
        <SecurityTab />
      </TabPanel>
    </>
  );
}
