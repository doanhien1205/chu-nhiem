import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function AttendancePage() {
  return (
    <>
      <PageHeader title="Chuyên cần" description="Điểm danh theo ngày (sáng/chiều), tổng hợp buổi nghỉ và tiến độ 45 buổi." />
      <UnderConstruction description="Điểm danh theo buổi, tổng hợp buổi nghỉ có phép/không phép và thanh tiến độ 45 buổi đang được xây dựng." />
    </>
  );
}
