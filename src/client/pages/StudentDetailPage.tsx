import { useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Award, CalendarCheck, ClipboardList, FileText, History, MessageCircle, MessageSquarePlus, Pencil, PhoneCall, UserRound, UserX } from 'lucide-react';
import { GENDER_LABEL } from '../../shared/labels';
import { useCurrentClass, useStudent } from '../api/hooks';
import { isApiClientError } from '../api/http';
import { Button } from '../components/ui/Button';
import { Callout, ErrorState } from '../components/ui/Callout';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { TabPanel, Tabs, type TabItem } from '../components/ui/Tabs';
import { formatDate } from '../lib/format';
import { StudentContactTab } from './students/StudentContactTab';
import { StudentAttendanceTab } from './students/StudentAttendanceTab';
import { StudentDisciplineTab } from './students/StudentDisciplineTab';
import { StudentFormModal } from './students/StudentFormModal';
import { StudentInfoTab } from './students/StudentInfoTab';
import { StudentMessagesTab } from './students/StudentMessagesTab';
import { StudentReportTab } from './students/StudentReportTab';
import { StudentScoresTab } from './students/StudentScoresTab';
import { StudentStatusBadge } from './students/StudentStatusBadge';
import { StudentTimelineTab } from './students/StudentTimelineTab';

type TabKey = 'info' | 'scores' | 'discipline' | 'attendance' | 'messages' | 'timeline' | 'contacts' | 'report';

const TAB_ITEMS: ReadonlyArray<TabItem<TabKey>> = [
  { value: 'info', label: 'Thông tin', icon: <UserRound /> },
  { value: 'scores', label: 'Điểm', icon: <ClipboardList /> },
  { value: 'discipline', label: 'Vi phạm & khen thưởng', icon: <Award /> },
  { value: 'attendance', label: 'Chuyên cần', icon: <CalendarCheck /> },
  { value: 'messages', label: 'Tin nhắn', icon: <MessageCircle /> },
  { value: 'timeline', label: 'Dòng thời gian', icon: <History /> },
  { value: 'contacts', label: 'Liên lạc', icon: <PhoneCall /> },
  { value: 'report', label: 'Phiếu liên lạc', icon: <FileText /> },
];
const PREFIX = 'student-detail';

function parseTab(raw: string | null): TabKey {
  return TAB_ITEMS.find((t) => t.value === raw)?.value ?? 'info';
}

/**
 * Hồ sơ học sinh: /hoc-sinh/:id (tab lưu ở ?tab=…).
 * Phần đầu trang và thanh tab được bọc `data-print-hide` để khi in (tab Phiếu liên lạc) chỉ còn phiếu.
 */
export function StudentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const { classId, classInfo, period, today } = useCurrentClass();
  const student = useStudent(valid ? id : null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get('tab'));
  const [editing, setEditing] = useState(false);

  const setTab = (next: TabKey) =>
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        if (next === 'info') sp.delete('tab');
        else sp.set('tab', next);
        return sp;
      },
      { replace: true },
    );

  const data = student.data;
  const notFound = student.isError && isApiClientError(student.error) && student.error.isNotFound;
  const title: ReactNode = data ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      {data.fullName}
      <StudentStatusBadge status={data.status} />
    </span>
  ) : valid && student.isPending ? (
    <Skeleton className="h-7 w-56" />
  ) : (
    'Hồ sơ học sinh'
  );

  let body: ReactNode;
  if (!valid) {
    body = <ErrorState error={new Error('Mã học sinh trên đường dẫn không hợp lệ.')} title="Không tìm thấy học sinh" />;
  } else if (notFound) {
    body = (
      <Card flush>
        <EmptyState
          icon={<UserX />}
          title="Không tìm thấy học sinh"
          description="Học sinh có thể đã bị xoá hoặc đường dẫn không đúng."
          action={<Button onClick={() => void navigate('/hoc-sinh')}>Về danh sách học sinh</Button>}
          size="lg"
        />
      </Card>
    );
  } else if (student.isError) {
    body = <ErrorState error={student.error} title="Không tải được hồ sơ học sinh" onRetry={() => void student.refetch()} retrying={student.isFetching} />;
  } else if (!student.data) {
    body = (
      <Card>
        <SkeletonText lines={8} />
      </Card>
    );
  } else {
    const s = student.data;
    body = (
      <>
        {s.classId !== classId && (
          <div data-print-hide>
            <Callout tone="warning" compact className="mb-4">
              Học sinh này thuộc lớp khác (không phải lớp {classInfo.name} đang chọn). Điểm, vi phạm, chuyên cần và tin nhắn bên dưới được tra theo lớp đang chọn.
            </Callout>
          </div>
        )}
        <TabPanel idPrefix={PREFIX} value="info" active={tab === 'info'}>
          <StudentInfoTab student={s} classId={classId} today={today} onEdit={() => setEditing(true)} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="scores" active={tab === 'scores'}>
          <StudentScoresTab studentId={s.id} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="discipline" active={tab === 'discipline'}>
          <StudentDisciplineTab classId={classId} studentId={s.id} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="attendance" active={tab === 'attendance'}>
          <StudentAttendanceTab classId={classId} studentId={s.id} classInfo={classInfo} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="messages" active={tab === 'messages'}>
          <StudentMessagesTab classId={classId} studentId={s.id} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="timeline" active={tab === 'timeline'}>
          <StudentTimelineTab studentId={s.id} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="contacts" active={tab === 'contacts'}>
          <StudentContactTab classId={classId} studentId={s.id} today={today} />
        </TabPanel>
        <TabPanel idPrefix={PREFIX} value="report" active={tab === 'report'}>
          <StudentReportTab studentId={s.id} defaultPeriod={period} />
        </TabPanel>
      </>
    );
  }

  return (
    <>
      <div data-print-hide>
        <PageHeader
          eyebrow={data ? `Mã HS: ${data.code || '—'}` : 'Hồ sơ học sinh'}
          title={title}
          documentTitle={data ? data.fullName : 'Hồ sơ học sinh'}
          description={
            data
              ? `Lớp ${classInfo.name} · ${GENDER_LABEL[data.gender]}${data.dob ? ` · Sinh ngày ${formatDate(data.dob)}` : ''}`
              : 'Thông tin cá nhân, phụ huynh, điểm số, vi phạm, chuyên cần, tin nhắn và phiếu liên lạc.'
          }
          backTo="/hoc-sinh"
          backLabel="Danh sách học sinh"
          actions={
            data && (
              <>
                <Button variant="secondary" leftIcon={<MessageSquarePlus />} onClick={() => void navigate(`/tin-nhan?studentId=${data.id}`)}>
                  Soạn tin
                </Button>
                <Button leftIcon={<Pencil />} onClick={() => setEditing(true)}>
                  Sửa thông tin
                </Button>
              </>
            )
          }
        >
          {data && <Tabs items={TAB_ITEMS} value={tab} onChange={setTab} idPrefix={PREFIX} aria-label="Mục hồ sơ học sinh" />}
        </PageHeader>
      </div>

      {body}

      {valid && <StudentFormModal open={editing} onClose={() => setEditing(false)} classId={classId} studentId={id} />}
    </>
  );
}
