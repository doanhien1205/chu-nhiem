import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown, ChevronRight, Download, History } from 'lucide-react';
import type { ActivityActor, ActivityEntry } from '../../../shared/types';
import { ACTIVITY_ACTOR_LABEL } from '../../../shared/labels';
import { useActivity, useStudents } from '../../api/hooks';
import { downloadBlob } from '../../api/http';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { Card, CardHeader } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Select, type SelectOption } from '../../components/ui/Select';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { formatDateTime, todayISO } from '../../lib/format';
import { useDebounce } from '../../lib/useDebounce';
import { useCurrentClass } from '../../providers/ClassContext';

const ACTOR_OPTIONS: ReadonlyArray<SelectOption<ActivityActor>> = (['gvcn', 'phu_huynh', 'thiet_bi', 'he_thong'] as const).map((a) => ({
  value: a,
  label: ACTIVITY_ACTOR_LABEL[a],
}));
const ACTOR_TONE: Record<ActivityActor, BadgeTone> = { gvcn: 'brand', phu_huynh: 'info', thiet_bi: 'warning', he_thong: 'neutral' };
const LIMIT_OPTIONS: ReadonlyArray<SelectOption<number>> = [100, 200, 500, 1000].map((n) => ({ value: n, label: `${n} dòng` }));

/** Nhãn tiếng Việt cho các đối tượng hay gặp (phân đoạn đường dẫn API) */
const ENTITY_LABEL: Record<string, string> = {
  students: 'Học sinh',
  guardians: 'Phụ huynh',
  scores: 'Điểm',
  violations: 'Vi phạm',
  commendations: 'Khen thưởng',
  attendance: 'Chuyên cần',
  conduct: 'Rèn luyện',
  messages: 'Tin nhắn',
  alerts: 'Cảnh báo',
  seating: 'Sơ đồ lớp',
  devices: 'Thiết bị',
  checkins: 'Check-in',
  fund: 'Quỹ lớp',
  journal: 'Sổ chủ nhiệm',
  announcements: 'Thông báo',
  'leave-requests': 'Xin phép',
  'lesson-logs': 'Sổ đầu bài',
  'contact-logs': 'Liên lạc',
  organization: 'Tổ chức lớp',
  portal: 'Cổng phụ huynh',
  settings: 'Cài đặt',
  subjects: 'Môn học',
  classes: 'Lớp',
};
const ACTION_LABEL: Record<string, string> = { create: 'Thêm', update: 'Sửa', delete: 'Xoá', send: 'Gửi', login: 'Đăng nhập', logout: 'Đăng xuất' };

const entityLabel = (e: string) => ENTITY_LABEL[e] ?? e;
const actionLabel = (a: string) => ACTION_LABEL[a] ?? a;

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: ReadonlyArray<ActivityEntry>): string {
  const header = ['Thời gian', 'Tác nhân', 'Chi tiết tác nhân', 'Hành động', 'Đối tượng', 'Mã đối tượng', 'Học sinh', 'Tóm tắt', 'Chi tiết'];
  const lines = rows.map((r) =>
    [formatDateTime(r.at), ACTIVITY_ACTOR_LABEL[r.actor] ?? r.actor, r.actorDetail, actionLabel(r.action), entityLabel(r.entity), r.entityId ?? '', r.studentName ?? '', r.summary, r.details]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...lines].join('\r\n');
}

/** Tab "Nhật ký hoạt động": dấu vết mọi thao tác ghi (GVCN, phụ huynh, thiết bị, hệ thống). */
export function ActivityTab() {
  const { classId, classInfo } = useCurrentClass();
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [actor, setActor] = useState<ActivityActor | ''>('');
  const [entityText, setEntityText] = useState('');
  const entity = useDebounce(entityText.trim(), 400);
  const [studentId, setStudentId] = useState<number | ''>('');
  const [limit, setLimit] = useState(200);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const students = useStudents(classId, { status: 'all' });
  const q = useActivity(classId, {
    from: from ?? undefined,
    to: to ?? undefined,
    actor: actor || undefined,
    entity: entity || undefined,
    studentId: studentId || undefined,
    limit,
  });
  const rows = q.data ?? [];
  const studentOptions: SelectOption<number>[] = (students.data ?? []).map((s) => ({ value: s.id, label: s.fullName }));
  const entityOptions = useMemo(() => Object.keys(ENTITY_LABEL), []);

  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const exportCsv = () => {
    const blob = new Blob(['﻿', toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, `NhatKyHoatDong_${classInfo.name.replace(/[\s/\\:*?"<>|]+/g, '_')}_${todayISO()}.csv`);
  };

  return (
    <Card flush>
      <CardHeader
        divider
        icon={<History />}
        title="Nhật ký hoạt động"
        description="Mọi thao tác thêm/sửa/xoá, gửi tin, duyệt đơn, phụ huynh đăng nhập cổng, thiết bị check-in… (mới nhất trước)."
        actions={
          <Button size="sm" variant="secondary" leftIcon={<Download />} onClick={exportCsv} disabled={rows.length === 0}>
            Tải CSV
          </Button>
        }
      />
      <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3 md:px-5">
        <DateInput size="sm" label="Từ ngày" value={from} onValueChange={setFrom} max={to ?? undefined} />
        <DateInput size="sm" label="Đến ngày" value={to} onValueChange={setTo} min={from ?? undefined} />
        <Select size="sm" label="Tác nhân" options={ACTOR_OPTIONS} value={actor} placeholder="Tất cả" onValueChange={setActor} containerClassName="w-36" />
        <div className="w-44">
          <Input size="sm" label="Đối tượng" value={entityText} onChange={(e) => setEntityText(e.target.value)} list="activity-entities" placeholder="vd students" />
          <datalist id="activity-entities">
            {entityOptions.map((e) => (
              <option key={e} value={e}>
                {ENTITY_LABEL[e]}
              </option>
            ))}
          </datalist>
        </div>
        <Select size="sm" label="Học sinh" options={studentOptions} value={studentId} placeholder="Tất cả" onValueChange={setStudentId} containerClassName="w-52" />
        <Select size="sm" label="Giới hạn" options={LIMIT_OPTIONS} value={limit} onValueChange={(v) => v !== '' && setLimit(v)} containerClassName="w-28" />
      </div>
      {q.isError ? (
        <div className="p-4">
          <ErrorState error={q.error} compact onRetry={() => void q.refetch()} retrying={q.isFetching} />
        </div>
      ) : q.isPending ? (
        <div className="p-4">
          <SkeletonTable rows={8} cols={5} />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState size="sm" icon={<History />} title="Không có hoạt động" description="Không có hoạt động nào phù hợp với bộ lọc." />
      ) : (
        <>
          <Table bare dense>
            <Thead>
              <tr>
                <Th className="w-8">
                  <span className="sr-only">Mở rộng</span>
                </Th>
                <Th>Thời gian</Th>
                <Th>Tác nhân</Th>
                <Th>Hành động</Th>
                <Th>Tóm tắt</Th>
                <Th>Học sinh</Th>
              </tr>
            </Thead>
            <Tbody>
              {rows.map((r) => {
                const open = expanded.has(r.id);
                const hasDetails = Object.keys(r.details ?? {}).length > 0;
                return (
                  <Fragment key={r.id}>
                    <Tr clickable={hasDetails} onClick={hasDetails ? () => toggle(r.id) : undefined}>
                      <Td>
                        {hasDetails && (
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-label={open ? 'Thu gọn' : 'Xem chi tiết'}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle(r.id);
                            }}
                            className="inline-flex size-6 items-center justify-center rounded text-fg-muted hover:bg-surface-muted"
                          >
                            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                          </button>
                        )}
                      </Td>
                      <Td nowrap className="tabular-nums">
                        {formatDateTime(r.at)}
                      </Td>
                      <Td>
                        <Badge size="sm" tone={ACTOR_TONE[r.actor] ?? 'neutral'}>
                          {ACTIVITY_ACTOR_LABEL[r.actor] ?? r.actor}
                        </Badge>
                        {r.actorDetail && <span className="ml-1 text-xs text-fg-muted">{r.actorDetail}</span>}
                      </Td>
                      <Td nowrap>
                        <span className="font-medium">{actionLabel(r.action)}</span> <span className="text-fg-muted">{entityLabel(r.entity)}</span>
                        {r.entityId !== null && <span className="ml-1 text-xs text-fg-subtle">#{r.entityId}</span>}
                      </Td>
                      <Td>{r.summary}</Td>
                      <Td nowrap>
                        {r.studentId ? (
                          <Link to={`/hoc-sinh/${r.studentId}?tab=timeline`} onClick={(e) => e.stopPropagation()} className="text-fg no-underline hover:text-brand-600">
                            {r.studentName ?? `#${r.studentId}`}
                          </Link>
                        ) : (
                          <span className="text-fg-subtle">—</span>
                        )}
                      </Td>
                    </Tr>
                    {open && (
                      <tr>
                        <td colSpan={6} className="border-b border-border bg-surface-muted px-4 py-2">
                          <pre className="max-h-64 overflow-auto text-xs whitespace-pre-wrap scrollbar-thin">{JSON.stringify(r.details, null, 2)}</pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </Tbody>
          </Table>
          {rows.length >= limit && (
            <p className="px-4 py-2 text-xs text-fg-muted md:px-5">Đang hiển thị {limit} dòng mới nhất – thu hẹp khoảng ngày hoặc tăng giới hạn để xem thêm.</p>
          )}
        </>
      )}
    </Card>
  );
}
