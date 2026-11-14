import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpenCheck, CalendarRange, FileCheck2, Megaphone, NotebookPen, PhoneCall, Users } from 'lucide-react';
import { useCurrentClass, useLeaveRequests } from '../api/hooks';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { AnnouncementsTab } from './journal/AnnouncementsTab';
import { ContactsTab } from './journal/ContactsTab';
import { LeaveTab } from './journal/LeaveTab';
import { LessonsTab } from './journal/LessonsTab';
import { MeetingsTab } from './journal/MeetingsTab';
import { OrganizationTab } from './journal/OrganizationTab';
import { WeekTab } from './journal/WeekTab';
import { isJournalTab, type JournalTab } from './journal/shared';

const ID_PREFIX = 'journal';

/**
 * Sổ chủ nhiệm (/so-chu-nhiem): nhật ký tuần/sinh hoạt lớp/họp phụ huynh, thông báo lớp (gửi Zalo),
 * đơn xin phép (duyệt), sổ đầu bài, tổ chức lớp (ban cán sự, tổ), nhật ký liên lạc. Xem docs/DESIGN.md mục 9.4 và 9.6.
 * Tab lưu ở `?tab=`.
 */
export function JournalPage() {
  const { classId } = useCurrentClass();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: JournalTab = isJournalTab(tabParam) ? tabParam : 'week';
  const pendingLeave = useLeaveRequests(classId, { status: 'cho_duyet' });

  const setTab = useCallback(
    (next: JournalTab) => {
      setSearchParams(
        (prev) => {
          const sp = new URLSearchParams(prev);
          if (next === 'week') sp.delete('tab');
          else sp.set('tab', next);
          return sp;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const items: TabItem<JournalTab>[] = [
    { value: 'week', label: 'Nhật ký tuần', icon: <NotebookPen /> },
    { value: 'meetings', label: 'Sinh hoạt & họp', icon: <CalendarRange /> },
    { value: 'announcements', label: 'Thông báo', icon: <Megaphone /> },
    { value: 'leave', label: 'Xin phép', icon: <FileCheck2 />, count: pendingLeave.data?.length ?? 0 },
    { value: 'lessons', label: 'Sổ đầu bài', icon: <BookOpenCheck /> },
    { value: 'organization', label: 'Tổ chức lớp', icon: <Users /> },
    { value: 'contacts', label: 'Liên lạc PH', icon: <PhoneCall /> },
  ];

  return (
    <>
      <div data-print-hide>
        <PageHeader
          title="Sổ chủ nhiệm"
          description="Nhật ký tuần và sinh hoạt lớp, thông báo gửi phụ huynh, đơn xin phép nghỉ, sổ đầu bài, tổ chức lớp và nhật ký liên lạc."
        >
          <Tabs items={items} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục sổ chủ nhiệm" />
        </PageHeader>
      </div>

      <TabPanel idPrefix={ID_PREFIX} value="week" active={tab === 'week'}>
        <WeekTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="meetings" active={tab === 'meetings'}>
        <MeetingsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="announcements" active={tab === 'announcements'}>
        <AnnouncementsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="leave" active={tab === 'leave'}>
        <LeaveTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="lessons" active={tab === 'lessons'}>
        <LessonsTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="organization" active={tab === 'organization'}>
        <OrganizationTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="contacts" active={tab === 'contacts'}>
        <ContactsTab />
      </TabPanel>
    </>
  );
}
