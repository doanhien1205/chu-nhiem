import { useNavigate } from 'react-router';
import { SearchX } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Không tìm thấy trang" />
      <Card flush>
        <EmptyState
          icon={<SearchX />}
          title="Đường dẫn không tồn tại"
          description="Trang bạn tìm có thể đã được di chuyển hoặc địa chỉ không đúng."
          action={<Button onClick={() => void navigate('/')}>Về trang Tổng quan</Button>}
          size="lg"
        />
      </Card>
    </>
  );
}
