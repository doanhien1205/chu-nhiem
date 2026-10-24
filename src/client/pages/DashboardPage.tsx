import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Tổng quan" description="Thẻ số liệu, cảnh báo mới, vi phạm gần đây, thi đua tuần và việc cần làm của lớp." />
      <UnderConstruction description="Số liệu nhanh của lớp, cảnh báo mới, vi phạm gần đây và bảng thi đua tuần sẽ hiển thị tại đây." />
    </>
  );
}
