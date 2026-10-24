import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function SummaryPage() {
  return (
    <>
      <PageHeader title="Tổng hợp" description="Bảng tổng hợp cuối kì/cuối năm, biểu đồ phân bố, khen thưởng, kiểm tra lại, xuất Excel và in phiếu liên lạc." />
      <UnderConstruction description="Bảng tổng hợp theo kì, biểu đồ phân bố, danh sách khen thưởng/kiểm tra lại, xuất Excel và in phiếu liên lạc đang được xây dựng." />
    </>
  );
}
