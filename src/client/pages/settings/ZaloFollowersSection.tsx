import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link2, RefreshCw, Unlink, UserCheck, Users } from 'lucide-react';
import type { Guardian, ZaloFollower, ZaloStatus } from '../../../shared/types';
import { GUARDIAN_RELATION_LABEL } from '../../../shared/labels';
import * as ep from '../../api/endpoints';
import { useCurrentClass, useStudent, useStudents, useZaloFollowers } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { DataTable, type Column } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/cn';
import { formatDateTime, formatPhone, initials } from '../../lib/format';

/** Nhãn phụ huynh đã ghép trong phiên (API followers chỉ trả guardianId) */
type GuardianLabels = Record<number, string>;

export function ZaloFollowersSection({ status }: { status: ZaloStatus }) {
  const qc = useQueryClient();
  const toast = useToast();
  const enabled = status.oa.configured || status.followers > 0;
  const followers = useZaloFollowers(enabled);
  const [matching, setMatching] = useState<ZaloFollower | null>(null);
  const [labels, setLabels] = useState<GuardianLabels>({});

  const invalidate = () => Promise.all([qc.invalidateQueries({ queryKey: keys.zaloFollowers() }), qc.invalidateQueries({ queryKey: keys.zaloStatus() })]);

  const sync = useMutation({
    mutationFn: () => ep.syncZaloFollowers(),
    onSuccess: (r) => {
      toast.success(`Đã đồng bộ ${r.total} người quan tâm`, { description: `Ghép được ${r.matched} với phụ huynh theo số điện thoại.` });
      return invalidate();
    },
    onError: (e) => toast.error('Không đồng bộ được', { description: errorMessage(e) }),
  });

  const unmatch = useMutation({
    mutationFn: (userId: string) => ep.matchZaloFollower(userId, null),
    onSuccess: () => {
      toast.success('Đã bỏ ghép');
      return invalidate();
    },
    onError: (e) => toast.error('Không bỏ ghép được', { description: errorMessage(e) }),
  });

  const rows = useMemo(() => [...(followers.data ?? [])].sort((a, b) => (a.guardianId === null ? 0 : 1) - (b.guardianId === null ? 0 : 1) || a.displayName.localeCompare(b.displayName, 'vi')), [followers.data]);

  const columns: Column<ZaloFollower>[] = [
    {
      key: 'user',
      header: 'Người quan tâm',
      cell: (f) => (
        <span className="flex items-center gap-2">
          {f.avatar ? (
            <img src={f.avatar} alt="" className="size-8 shrink-0 rounded-full object-cover" loading="lazy" />
          ) : (
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-200" aria-hidden="true">
              {initials(f.displayName || '?')}
            </span>
          )}
          <span className="min-w-0">
            <span className="block font-medium">{f.displayName || <span className="text-fg-subtle">(không tên)</span>}</span>
            <span className="block font-mono text-[11px] text-fg-subtle">{f.userId}</span>
          </span>
        </span>
      ),
    },
    { key: 'phone', header: 'SĐT', nowrap: true, cell: (f) => <span className="tabular-nums">{formatPhone(f.phone) || <span className="text-fg-subtle">—</span>}</span> },
    { key: 'syncedAt', header: 'Đồng bộ', hideBelow: 'lg', nowrap: true, cell: (f) => <span className="text-xs text-fg-muted tabular-nums">{formatDateTime(f.syncedAt)}</span> },
    {
      key: 'guardian',
      header: 'Phụ huynh',
      cell: (f) =>
        f.guardianId !== null ? (
          <span className="inline-flex flex-wrap items-center gap-1">
            <Badge tone="success" size="sm" icon={<UserCheck />}>
              Đã ghép
            </Badge>
            <span className="text-xs text-fg-muted">{labels[f.guardianId] ?? `PH #${f.guardianId}`}</span>
          </span>
        ) : (
          <Badge tone="neutral" size="sm">
            Chưa ghép
          </Badge>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      nowrap: true,
      cell: (f) => (
        <span className="inline-flex items-center gap-1">
          <Button size="xs" variant="secondary" leftIcon={<Link2 />} onClick={() => setMatching(f)}>
            {f.guardianId !== null ? 'Ghép lại' : 'Ghép phụ huynh'}
          </Button>
          {f.guardianId !== null && (
            <Button size="xs" variant="ghost" leftIcon={<Unlink />} onClick={() => unmatch.mutate(f.userId)} loading={unmatch.isPending && unmatch.variables === f.userId} disabled={unmatch.isPending}>
              Bỏ ghép
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        icon={<Users />}
        title="Người quan tâm OA"
        description={`${status.followers} người quan tâm, ${status.matchedFollowers} đã ghép với phụ huynh. Tin OA chỉ gửi được tới phụ huynh đã ghép.`}
        actions={
          <Button size="sm" variant="secondary" leftIcon={<RefreshCw />} onClick={() => sync.mutate()} loading={sync.isPending} disabled={!status.oa.configured || !status.oa.hasAccessToken}>
            Đồng bộ người quan tâm
          </Button>
        }
      />
      {!enabled ? (
        <Callout tone="neutral" compact>
          Cấu hình OA và kết nối OAuth để đồng bộ danh sách người quan tâm.
        </Callout>
      ) : followers.isError ? (
        <ErrorState error={followers.error} onRetry={() => void followers.refetch()} retrying={followers.isFetching} compact />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(f) => f.userId}
          loading={followers.isPending}
          dense
          emptyTitle="Chưa có người quan tâm nào được đồng bộ"
          emptyDescription="Mời phụ huynh quan tâm OA rồi bấm “Đồng bộ người quan tâm”."
          caption="Danh sách người quan tâm OA"
        />
      )}

      <FollowerMatchModal
        follower={matching}
        onClose={() => setMatching(null)}
        onMatched={(guardianId, label) => {
          setLabels((l) => ({ ...l, [guardianId]: label }));
          setMatching(null);
          void invalidate();
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------
// Ghép người quan tâm với phụ huynh: chọn học sinh → chọn phụ huynh
// ---------------------------------------------------------------------

function FollowerMatchModal({ follower, onClose, onMatched }: { follower: ZaloFollower | null; onClose: () => void; onMatched: (guardianId: number, label: string) => void }) {
  return follower ? <FollowerMatchInner key={follower.userId} follower={follower} onClose={onClose} onMatched={onMatched} /> : null;
}

function FollowerMatchInner({ follower, onClose, onMatched }: { follower: ZaloFollower; onClose: () => void; onMatched: (guardianId: number, label: string) => void }) {
  const { classId } = useCurrentClass();
  const toast = useToast();
  const students = useStudents(classId, { status: 'all' });
  const [studentId, setStudentId] = useState<number | ''>('');
  const [guardianId, setGuardianId] = useState<number | null>(null);
  const student = useStudent(studentId === '' ? null : studentId);

  const studentOptions = useMemo(
    () => [...(students.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'vi')).map((s) => ({ value: s.id, label: `${s.fullName}${s.code ? ` (${s.code})` : ''}` })),
    [students.data],
  );
  const guardians: Guardian[] = student.data?.guardians ?? [];

  const match = useMutation({
    mutationFn: (gid: number) => ep.matchZaloFollower(follower.userId, gid),
    onSuccess: (_f, gid) => {
      const g = guardians.find((x) => x.id === gid);
      const label = g ? `${g.name} (${GUARDIAN_RELATION_LABEL[g.relation]} em ${student.data?.fullName ?? ''})` : `PH #${gid}`;
      toast.success('Đã ghép phụ huynh', { description: `${follower.displayName} ↔ ${label}` });
      onMatched(gid, label);
    },
    onError: (e) => toast.error('Không ghép được', { description: errorMessage(e) }),
  });

  return (
    <Modal
      open
      onClose={() => {
        if (!match.isPending) onClose();
      }}
      title="Ghép người quan tâm với phụ huynh"
      description={`${follower.displayName || follower.userId}${follower.phone ? ` · ${formatPhone(follower.phone)}` : ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={match.isPending}>
            Huỷ
          </Button>
          <Button onClick={() => guardianId !== null && match.mutate(guardianId)} disabled={guardianId === null} loading={match.isPending}>
            Ghép
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {students.isError ? (
          <ErrorState error={students.error} compact />
        ) : (
          <Select
            label="Học sinh"
            options={studentOptions}
            value={studentId}
            placeholder={students.isPending ? 'Đang tải…' : '— Chọn học sinh —'}
            disabled={students.isPending}
            onValueChange={(v) => {
              setStudentId(v);
              setGuardianId(null);
            }}
            autoFocus
          />
        )}
        {studentId !== '' && (
          <div>
            <p className="mb-1.5 text-sm font-medium">Phụ huynh</p>
            {student.isPending ? (
              <SkeletonText lines={2} />
            ) : student.isError ? (
              <ErrorState error={student.error} compact />
            ) : guardians.length === 0 ? (
              <Callout tone="warning" compact>
                Học sinh chưa có phụ huynh – thêm phụ huynh trong hồ sơ học sinh trước.
              </Callout>
            ) : (
              <div role="radiogroup" className="flex flex-col gap-2">
                {guardians.map((g) => {
                  const checked = guardianId === g.id;
                  const samePhone = follower.phone && g.phone && formatPhone(follower.phone) === formatPhone(g.phone);
                  return (
                    <label key={g.id} className={cn('flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm', checked ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40' : 'border-border')}>
                      <input type="radio" name="guardian" checked={checked} onChange={() => setGuardianId(g.id)} className="mt-1 accent-brand-600" />
                      <span className="min-w-0">
                        <span className="font-medium">{g.name}</span> <span className="text-fg-muted">· {GUARDIAN_RELATION_LABEL[g.relation]}</span>
                        <span className="block text-xs text-fg-muted tabular-nums">
                          {formatPhone(g.phone) || 'Chưa có SĐT'}
                          {g.zaloUserId && <span className="ml-2 text-info-700">đã ghép Zalo khác</span>}
                          {samePhone && <span className="ml-2 text-success-700">trùng SĐT với người quan tâm</span>}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
