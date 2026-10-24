import { useParams } from 'react-router';
import { useStudent } from '../api/hooks';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/Callout';
import { UnderConstruction } from '../components/UnderConstruction';

export function StudentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const student = useStudent(valid ? id : null);

  const title = student.data ? student.data.fullName : valid && student.isPending ? <Skeleton className="h-7 w-56" /> : 'Hồ sơ học sinh';

  return (
    <>
      <PageHeader
        eyebrow="Hồ sơ học sinh"
        title={title}
        documentTitle={student.data ? student.data.fullName : 'Hồ sơ học sinh'}
        description={student.data ? `Mã HS: ${student.data.code || '—'}` : 'Thông tin cá nhân, phụ huynh, điểm số, vi phạm, chuyên cần và tin nhắn.'}
        backTo="/hoc-sinh"
        backLabel="Danh sách học sinh"
      />
      {!valid ? (
        <ErrorState error={new Error('Mã học sinh trên đường dẫn không hợp lệ.')} title="Không tìm thấy học sinh" />
      ) : student.isError ? (
        <ErrorState error={student.error} title="Không tải được hồ sơ học sinh" onRetry={() => void student.refetch()} retrying={student.isFetching} />
      ) : (
        <UnderConstruction description="Hồ sơ chi tiết (thông tin, phụ huynh, điểm, vi phạm, chuyên cần, tin nhắn) đang được xây dựng." />
      )}
    </>
  );
}
