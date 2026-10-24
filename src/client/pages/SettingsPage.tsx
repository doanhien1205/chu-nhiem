import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Cài đặt" description="Lớp/năm học, môn học, danh mục lỗi, ngưỡng cảnh báo, thi đua, Zalo và mật khẩu." />
      <UnderConstruction description="Cấu hình lớp, môn học, danh mục lỗi, ngưỡng cảnh báo, thi đua, Zalo và mật khẩu đang được xây dựng." />
    </>
  );
}
