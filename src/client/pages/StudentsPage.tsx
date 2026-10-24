import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function StudentsPage() {
  return (
    <>
      <PageHeader title="Học sinh" description="Danh sách học sinh, tìm kiếm, nhập/xuất Excel và hồ sơ phụ huynh." />
      <UnderConstruction description="Danh sách học sinh với tìm kiếm, nhập/xuất Excel và quản lý phụ huynh đang được xây dựng." />
    </>
  );
}
