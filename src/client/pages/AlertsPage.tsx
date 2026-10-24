import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function AlertsPage() {
  return (
    <>
      <PageHeader title="Cảnh báo" description="Học sinh có điểm thấp, nguy cơ Chưa đạt, nghỉ nhiều hoặc vi phạm lặp lại; đánh dấu đã xử lý và gửi Zalo." />
      <UnderConstruction description="Danh sách cảnh báo theo mức/học sinh với nút đánh dấu đã xử lý và gửi Zalo đang được xây dựng." />
    </>
  );
}
