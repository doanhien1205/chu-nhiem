import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function MessagesPage() {
  return (
    <>
      <PageHeader title="Tin nhắn Zalo" description="Soạn và gửi tin cho phụ huynh theo mẫu, hàng chờ gửi thủ công, lịch sử gửi và mẫu tin." />
      <UnderConstruction description="Soạn tin theo mẫu, xem trước, hàng chờ gửi thủ công (deep-link), lịch sử và quản lý mẫu tin đang được xây dựng." />
    </>
  );
}
