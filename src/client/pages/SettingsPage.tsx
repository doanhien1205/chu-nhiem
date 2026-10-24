import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { Bell, BookOpen, MessageCircle, School, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { AlertsTab } from './settings/AlertsTab';
import { ClassTab } from './settings/ClassTab';
import { SecurityTab } from './settings/SecurityTab';
import { SubjectsTab } from './settings/SubjectsTab';
import { ZaloTab } from './settings/ZaloTab';
import { isSettingsTab, type SettingsTab } from './settings/shared';

const ID_PREFIX = 'settings';

const ITEMS: TabItem<SettingsTab>[] = [
  { value: 'class', label: 'Lớp & năm học', icon: <School /> },
  { value: 'subjects', label: 'Môn học', icon: <BookOpen /> },
  { value: 'alerts', label: 'Cảnh báo & thi đua', icon: <Bell /> },
  { value: 'zalo', label: 'Zalo', icon: <MessageCircle /> },
  { value: 'security', label: 'Bảo mật', icon: <ShieldCheck /> },
];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: SettingsTab = isSettingsTab(tabParam) ? tabParam : 'class';

  const setTab = useCallback(
    (next: SettingsTab) => {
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
      <PageHeader title="Cài đặt" description="Lớp/năm học, môn học, ngưỡng cảnh báo, thi đua, kênh Zalo và mật khẩu.">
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
      <TabPanel idPrefix={ID_PREFIX} value="security" active={tab === 'security'}>
        <SecurityTab />
      </TabPanel>
    </>
  );
}
