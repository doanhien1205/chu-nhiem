import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { FileText, History, MessageSquarePlus, Send } from 'lucide-react';
import { useCurrentClass, useMessages } from '../api/hooks';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { ComposeTab } from './messages/ComposeTab';
import { HistoryTab } from './messages/HistoryTab';
import { ManualQueueTab } from './messages/ManualQueueTab';
import { TemplatesTab } from './messages/TemplatesTab';
import { isMessagesTab, type MessagesTab } from './messages/shared';

const ID_PREFIX = 'messages';

export function MessagesPage() {
  const { classId } = useCurrentClass();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: MessagesTab = isMessagesTab(tabParam) ? tabParam : 'compose';
  const pending = useMessages(classId, { status: 'manual_pending' });

  const setTab = useCallback(
    (next: MessagesTab) => {
      setSearchParams(
        (prev) => {
          const sp = new URLSearchParams(prev);
          if (next === 'compose') sp.delete('tab');
          else sp.set('tab', next);
          return sp;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const items: TabItem<MessagesTab>[] = [
    { value: 'compose', label: 'Soạn tin', icon: <MessageSquarePlus /> },
    { value: 'manual', label: 'Chờ gửi thủ công', icon: <Send />, count: pending.data?.length ?? 0 },
    { value: 'history', label: 'Lịch sử', icon: <History /> },
    { value: 'templates', label: 'Mẫu tin nhắn', icon: <FileText /> },
  ];

  return (
    <>
      <PageHeader title="Tin nhắn Zalo" description="Soạn và gửi tin cho phụ huynh theo mẫu, hàng chờ gửi thủ công, lịch sử gửi và mẫu tin.">
        <Tabs items={items} value={tab} onChange={setTab} idPrefix={ID_PREFIX} aria-label="Các mục tin nhắn" />
      </PageHeader>

      <TabPanel idPrefix={ID_PREFIX} value="compose" active={tab === 'compose'}>
        <ComposeTab
          onSent={(results, provider) => {
            if (provider === 'manual' || results.some((r) => r.status === 'manual_pending')) setTab('manual');
          }}
        />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="manual" active={tab === 'manual'}>
        <ManualQueueTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="history" active={tab === 'history'}>
        <HistoryTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="templates" active={tab === 'templates'}>
        <TemplatesTab />
      </TabPanel>
    </>
  );
}
