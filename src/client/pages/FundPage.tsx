import { useSearchParams } from 'react-router';
import { BookOpen, Grid3x3, LayoutDashboard, ListChecks } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { useCurrentClass } from '../providers/ClassContext';
import { ItemsTab } from './fund/ItemsTab';
import { LedgerTab } from './fund/LedgerTab';
import { OverviewTab } from './fund/OverviewTab';
import { StudentsTab } from './fund/StudentsTab';

type TabKey = 'tong-quan' | 'khoan-thu' | 'so-quy' | 'theo-hoc-sinh';

const TABS: ReadonlyArray<TabItem<TabKey>> = [
  { value: 'tong-quan', label: 'Tổng quan', icon: <LayoutDashboard /> },
  { value: 'khoan-thu', label: 'Khoản thu', icon: <ListChecks /> },
  { value: 'so-quy', label: 'Sổ quỹ', icon: <BookOpen /> },
  { value: 'theo-hoc-sinh', label: 'Theo học sinh', icon: <Grid3x3 /> },
];

const ID_PREFIX = 'quy-lop';

function isTabKey(v: string | null): v is TabKey {
  return TABS.some((t) => t.value === v);
}

/**
 * Quỹ lớp (/quy-lop): tổng quan số dư, khoản thu & trạng thái nộp tiền, sổ quỹ thu/chi, ma trận theo học sinh,
 * xuất Excel, công khai quỹ qua Zalo. Xem docs/DESIGN.md mục 9.2 và 9.6.
 * Tab lưu ở `?tab=`, khoản thu đang chọn ở `?item=`.
 */
export function FundPage() {
  const { classInfo } = useCurrentClass();
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get('tab');
  const tab: TabKey = isTabKey(raw) ? raw : 'tong-quan';
  const itemParam = Number(searchParams.get('item'));
  const selectedItem = Number.isInteger(itemParam) && itemParam > 0 ? itemParam : null;

  const update = (patch: { tab?: TabKey; item?: number | null }) =>
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        if (patch.tab !== undefined) {
          if (patch.tab === 'tong-quan') sp.delete('tab');
          else sp.set('tab', patch.tab);
        }
        if (patch.item !== undefined) {
          if (patch.item === null) sp.delete('item');
          else sp.set('item', String(patch.item));
        }
        return sp;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader
        title="Quỹ lớp"
        description={`Số dư, các khoản thu và tình trạng nộp tiền của từng học sinh, sổ quỹ thu/chi lớp ${classInfo.name} – xuất Excel và công khai quỹ cho phụ huynh.`}
      >
        <Tabs items={TABS} value={tab} onChange={(t) => update({ tab: t })} idPrefix={ID_PREFIX} aria-label="Các mục quỹ lớp" />
      </PageHeader>
      <TabPanel idPrefix={ID_PREFIX} value="tong-quan" active={tab === 'tong-quan'}>
        <OverviewTab onOpenItem={(id) => update({ tab: 'khoan-thu', item: id })} />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="khoan-thu" active={tab === 'khoan-thu'}>
        <ItemsTab selectedId={selectedItem} onSelect={(id) => update({ item: id })} />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="so-quy" active={tab === 'so-quy'}>
        <LedgerTab />
      </TabPanel>
      <TabPanel idPrefix={ID_PREFIX} value="theo-hoc-sinh" active={tab === 'theo-hoc-sinh'}>
        <StudentsTab />
      </TabPanel>
    </>
  );
}
