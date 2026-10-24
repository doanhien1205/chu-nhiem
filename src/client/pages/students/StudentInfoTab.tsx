import { useState, type ReactNode } from 'react';
import { ExternalLink, Pencil, Phone, Plus, Trash2, Users } from 'lucide-react';
import type { Guardian, StudentWithGuardians } from '../../../shared/types';
import { GENDER_LABEL, GUARDIAN_RELATION_LABEL } from '../../../shared/labels';
import { useSubjects } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { Tooltip } from '../../components/ui/Tooltip';
import { formatDate, formatPhone, normalizePhone, parseDate } from '../../lib/format';
import { useGuardianMutations } from './api';
import { GuardianFormModal } from './GuardianFormModal';
import { StudentStatusBadge } from './StudentStatusBadge';

/** `tel:0912345678` khi SĐT hợp lệ, ngược lại null. */
export function telLink(phone: string | null | undefined): string | null {
  const p = normalizePhone(phone);
  return /^0\d{9}$/.test(p) ? `tel:${p}` : null;
}

/** `https://zalo.me/84912345678` khi SĐT hợp lệ, ngược lại null. */
export function zaloLink(phone: string | null | undefined): string | null {
  const p = normalizePhone(phone);
  return /^0\d{9}$/.test(p) ? `https://zalo.me/84${p.slice(1)}` : null;
}

function ageAt(dob: string | null, today: string): number | null {
  const d = parseDate(dob);
  const t = parseDate(today);
  if (!d || !t) return null;
  let a = t.getFullYear() - d.getFullYear();
  const m = t.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a -= 1;
  return a >= 0 ? a : null;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-fg-muted">{label}</dt>
      <dd className="min-w-0 break-words text-fg">{children}</dd>
    </>
  );
}

export interface StudentInfoTabProps {
  student: StudentWithGuardians;
  classId: number;
  today: string;
  onEdit: () => void;
}

/** Tab "Thông tin": thẻ thông tin cá nhân + bảng phụ huynh (gọi / Zalo / thêm / sửa / xoá). */
export function StudentInfoTab({ student, classId, today, onEdit }: StudentInfoTabProps) {
  const subjects = useSubjects(classId);
  const gm = useGuardianMutations(classId, student.id);
  const toast = useToast();
  const [guardianModal, setGuardianModal] = useState<{ open: boolean; guardian: Guardian | null }>({ open: false, guardian: null });
  const [deleting, setDeleting] = useState<Guardian | null>(null);

  const exemptNames = student.exemptSubjectCodes.map((code) => subjects.data?.find((s) => s.code === code)?.name ?? code);
  const age = ageAt(student.dob, today);

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await gm.remove.mutateAsync(deleting.id);
      toast.success(`Đã xoá phụ huynh ${deleting.name}`);
      setDeleting(null);
    } catch (e) {
      toast.error('Không xoá được phụ huynh', { description: errorMessage(e) });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader
          title="Thông tin cá nhân"
          actions={
            <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={onEdit}>
              Sửa thông tin
            </Button>
          }
        />
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <Row label="Mã học sinh">
            <span className="font-mono">{student.code || '—'}</span>
          </Row>
          <Row label="Họ và tên">
            <span className="font-medium">{student.fullName}</span>
          </Row>
          <Row label="Ngày sinh">
            {student.dob ? (
              <>
                {formatDate(student.dob)}
                {age !== null && <span className="ml-1 text-fg-muted">({age} tuổi)</span>}
              </>
            ) : (
              '—'
            )}
          </Row>
          <Row label="Giới tính">{GENDER_LABEL[student.gender]}</Row>
          <Row label="Dân tộc">{student.ethnicity || '—'}</Row>
          <Row label="Địa chỉ">{student.address || '—'}</Row>
          <Row label="Trạng thái">
            <StudentStatusBadge status={student.status} size="sm" />
          </Row>
          <Row label="Ngày vào lớp">{student.joinedAt ? formatDate(student.joinedAt) : '—'}</Row>
          {(student.leftAt || student.status !== 'active') && <Row label="Ngày rời lớp">{student.leftAt ? formatDate(student.leftAt) : '—'}</Row>}
          <Row label="Miễn học môn">
            {exemptNames.length === 0 ? (
              '—'
            ) : (
              <span className="flex flex-wrap gap-1">
                {exemptNames.map((n) => (
                  <Badge key={n} tone="info" size="sm">
                    {n}
                  </Badge>
                ))}
              </span>
            )}
          </Row>
          <Row label="Ghi chú">
            <span className="whitespace-pre-line">{student.note || '—'}</span>
          </Row>
        </dl>
      </Card>

      <Card className="lg:col-span-3" flush>
        <CardHeader
          divider
          title="Phụ huynh"
          description="Người nhận liên lạc, thông báo Zalo và phiếu liên lạc."
          actions={
            <Button size="sm" leftIcon={<Plus />} onClick={() => setGuardianModal({ open: true, guardian: null })}>
              Thêm phụ huynh
            </Button>
          }
        />
        {student.guardians.length === 0 ? (
          <EmptyState
            size="sm"
            icon={<Users />}
            title="Chưa có phụ huynh"
            description="Thêm phụ huynh để có thể gọi điện và gửi thông báo Zalo."
            action={
              <Button size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => setGuardianModal({ open: true, guardian: null })}>
                Thêm phụ huynh
              </Button>
            }
          />
        ) : (
          <Table bare>
            <Thead>
              <tr>
                <Th>Họ tên</Th>
                <Th>Quan hệ</Th>
                <Th>Điện thoại</Th>
                <Th>Zalo</Th>
                <Th align="center">Nhận TB</Th>
                <Th align="right">
                  <span className="sr-only">Thao tác</span>
                </Th>
              </tr>
            </Thead>
            <Tbody>
              {student.guardians.map((g) => {
                const tel = telLink(g.phone);
                const zalo = zaloLink(g.zaloPhone || g.phone);
                return (
                  <Tr key={g.id}>
                    <Td>
                      <span className="font-medium">{g.name}</span>
                      {g.isPrimary && (
                        <Badge tone="brand" size="sm" className="ml-2">
                          Chính
                        </Badge>
                      )}
                      {g.note && <p className="mt-0.5 text-xs text-fg-muted">{g.note}</p>}
                    </Td>
                    <Td muted nowrap>
                      {GUARDIAN_RELATION_LABEL[g.relation]}
                    </Td>
                    <Td nowrap>
                      {g.phone ? (
                        tel ? (
                          <a href={tel} className="inline-flex items-center gap-1 tabular-nums no-underline hover:underline">
                            <Phone className="size-3.5" aria-hidden="true" />
                            {formatPhone(g.phone)}
                          </a>
                        ) : (
                          <span className="tabular-nums">{g.phone}</span>
                        )
                      ) : (
                        <span className="text-fg-subtle">—</span>
                      )}
                    </Td>
                    <Td nowrap>
                      {zalo ? (
                        <a
                          href={zalo}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 tabular-nums no-underline hover:underline"
                          title="Mở Zalo"
                        >
                          {formatPhone(g.zaloPhone || g.phone)}
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-fg-subtle">—</span>
                      )}
                      {g.zaloUserId && (
                        <Badge tone="success" size="sm" className="ml-2" title={`Đã ghép OA: ${g.zaloUserId}`}>
                          OA
                        </Badge>
                      )}
                    </Td>
                    <Td align="center">
                      {g.notify ? (
                        <Badge tone="success" size="sm">
                          Có
                        </Badge>
                      ) : (
                        <Badge tone="neutral" size="sm" variant="outline">
                          Không
                        </Badge>
                      )}
                    </Td>
                    <Td align="right" nowrap>
                      <span className="inline-flex items-center gap-1">
                        <Tooltip content="Sửa">
                          <Button variant="ghost" size="icon-sm" aria-label={`Sửa phụ huynh ${g.name}`} onClick={() => setGuardianModal({ open: true, guardian: g })}>
                            <Pencil />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Xoá">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-danger-600 hover:text-danger-700"
                            aria-label={`Xoá phụ huynh ${g.name}`}
                            onClick={() => setDeleting(g)}
                          >
                            <Trash2 />
                          </Button>
                        </Tooltip>
                      </span>
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        )}
      </Card>

      <GuardianFormModal
        open={guardianModal.open}
        onClose={() => setGuardianModal((m) => ({ ...m, open: false }))}
        classId={classId}
        studentId={student.id}
        guardian={guardianModal.guardian}
      />
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Xoá phụ huynh?"
        description={deleting ? `Xoá ${deleting.name} (${GUARDIAN_RELATION_LABEL[deleting.relation]}) khỏi danh sách phụ huynh của ${student.fullName}. Lịch sử tin nhắn đã gửi vẫn được giữ.` : undefined}
        confirmLabel="Xoá"
        loading={gm.remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
