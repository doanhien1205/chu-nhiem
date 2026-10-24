import { Link } from 'react-router';
import { Award, ShieldAlert } from 'lucide-react';
import { COMMENDATION_KIND_LABEL, MEASURE_LABEL } from '../../../shared/labels';
import { useCommendations, useViolations } from '../../api/hooks';
import { SeverityBadge } from '../../components/SeverityBadge';
import { Badge } from '../../components/ui/Badge';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { formatDate } from '../../lib/format';

export interface StudentDisciplineTabProps {
  classId: number;
  studentId: number;
}

/** Tab "Vi phạm & khen thưởng" – chỉ hiển thị; ghi nhận/sửa ở trang Vi phạm & kỷ luật. */
export function StudentDisciplineTab({ classId, studentId }: StudentDisciplineTabProps) {
  const violations = useViolations(classId, { studentId });
  const commendations = useCommendations(classId);

  const vList = [...(violations.data ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const cList = (commendations.data ?? []).filter((c) => c.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const vPoints = vList.reduce((s, v) => s + v.points, 0);
  const cPoints = cList.reduce((s, c) => s + c.points, 0);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card flush>
        <CardHeader
          divider
          icon={<ShieldAlert />}
          title="Vi phạm nội quy"
          description={vList.length > 0 ? `${vList.length} lần · ${vPoints} điểm trừ thi đua` : 'Chưa ghi nhận vi phạm nào.'}
          actions={
            <Link to="/vi-pham" className="text-sm font-medium no-underline hover:underline">
              Trang Vi phạm
            </Link>
          }
        />
        {violations.isPending ? (
          <div className="p-4">
            <SkeletonTable rows={4} cols={5} />
          </div>
        ) : violations.isError ? (
          <div className="p-4">
            <ErrorState error={violations.error} compact onRetry={() => void violations.refetch()} retrying={violations.isFetching} />
          </div>
        ) : vList.length === 0 ? (
          <EmptyState size="sm" icon={<ShieldAlert />} title="Không có vi phạm" description="Học sinh chưa bị ghi nhận vi phạm nội quy nào." />
        ) : (
          <Table bare>
            <Thead>
              <tr>
                <Th>Ngày</Th>
                <Th>Lỗi vi phạm</Th>
                <Th>Mức độ</Th>
                <Th numeric>Điểm trừ</Th>
                <Th>Biện pháp</Th>
                <Th align="center">Báo PH</Th>
              </tr>
            </Thead>
            <Tbody>
              {vList.map((v) => (
                <Tr key={v.id}>
                  <Td nowrap className="tabular-nums">
                    {formatDate(v.date)}
                  </Td>
                  <Td>
                    <span className="font-medium">{v.title || v.typeName || 'Vi phạm'}</span>
                    {v.typeName && v.title && v.title !== v.typeName && <span className="ml-1 text-xs text-fg-muted">({v.typeName})</span>}
                    {v.description && <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{v.description}</p>}
                  </Td>
                  <Td>
                    <SeverityBadge severity={v.severity} size="sm" />
                  </Td>
                  <Td numeric>{v.points > 0 ? `−${v.points}` : '0'}</Td>
                  <Td>
                    {v.measure ? (
                      <>
                        <span className="text-sm">{MEASURE_LABEL[v.measure]}</span>
                        {v.completedAt && (
                          <Badge tone="success" size="sm" variant="outline" className="ml-1">
                            Đã xong
                          </Badge>
                        )}
                      </>
                    ) : (
                      <span className="text-fg-subtle">—</span>
                    )}
                  </Td>
                  <Td align="center">
                    {v.parentNotifiedAt ? (
                      <Badge tone="success" size="sm" title={`Đã báo ${formatDate(v.parentNotifiedAt)}`}>
                        Đã báo
                      </Badge>
                    ) : (
                      <Badge tone="neutral" size="sm" variant="outline">
                        Chưa
                      </Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      <Card flush>
        <CardHeader
          divider
          icon={<Award />}
          title="Khen thưởng"
          description={cList.length > 0 ? `${cList.length} lần · +${cPoints} điểm thi đua` : 'Chưa có khen thưởng.'}
          actions={
            <Link to="/vi-pham" className="text-sm font-medium no-underline hover:underline">
              Ghi khen thưởng
            </Link>
          }
        />
        {commendations.isPending ? (
          <div className="p-4">
            <SkeletonTable rows={3} cols={4} />
          </div>
        ) : commendations.isError ? (
          <div className="p-4">
            <ErrorState error={commendations.error} compact onRetry={() => void commendations.refetch()} retrying={commendations.isFetching} />
          </div>
        ) : cList.length === 0 ? (
          <EmptyState size="sm" icon={<Award />} title="Chưa có khen thưởng" description="Tuyên dương, giấy khen, thư khen… sẽ hiển thị ở đây." />
        ) : (
          <Table bare>
            <Thead>
              <tr>
                <Th>Ngày</Th>
                <Th>Nội dung</Th>
                <Th>Hình thức</Th>
                <Th numeric>Điểm cộng</Th>
              </tr>
            </Thead>
            <Tbody>
              {cList.map((c) => (
                <Tr key={c.id}>
                  <Td nowrap className="tabular-nums">
                    {formatDate(c.date)}
                  </Td>
                  <Td>
                    <span className="font-medium">{c.title}</span>
                    {c.note && <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{c.note}</p>}
                  </Td>
                  <Td muted>{COMMENDATION_KIND_LABEL[c.kind]}</Td>
                  <Td numeric>{c.points > 0 ? `+${c.points}` : '0'}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
