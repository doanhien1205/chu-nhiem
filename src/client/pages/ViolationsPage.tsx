import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function ViolationsPage() {
  return (
    <>
      <PageHeader title="Vi phạm & kỷ luật" description="Ghi nhận vi phạm, biện pháp kỷ luật theo TT19/2025, danh mục lỗi và bảng thi đua tuần." />
      <UnderConstruction description="Ghi vi phạm nhanh, lọc danh sách, biện pháp kỷ luật và bảng thi đua tuần đang được xây dựng." />
    </>
  );
}
