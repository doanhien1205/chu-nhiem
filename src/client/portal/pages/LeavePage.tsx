import { useState, type FormEvent } from 'react';
import { FilePlus2, FileText, Send } from 'lucide-react';
import type { LeaveSessions } from '../../../shared/types';
import { portalLeaveRequestSchema } from '../../../shared/schemas';
import { diffDays } from '../../../shared/dates';
import { LEAVE_SESSIONS_LABEL } from '../../../shared/labels';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { DateInput } from '../../components/ui/DateInput';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { todayISO } from '../../lib/format';
import { useCreatePortalLeaveRequest, usePortalLeaveRequests, usePortalOverview } from '../api';
import { LeaveRequestItem } from '../components/LeaveRequestItem';
import { PortalPage, SectionTitle } from '../components/PortalPage';
import { QueryBoundary } from '../components/QueryBoundary';
import { isFeatureDisabledError, useSessionGuard } from '../components/useSessionGuard';

const MAX_DAYS = 30;
const SESSION_OPTIONS = (Object.keys(LEAVE_SESSIONS_LABEL) as LeaveSessions[]).map((v) => ({ value: v, label: LEAVE_SESSIONS_LABEL[v] }));

export function LeavePage() {
  const overview = usePortalOverview();
  const list = usePortalLeaveRequests();
  const allow = overview.data?.settings.allowLeaveRequests;
  return (
    <PortalPage title="Xin phép nghỉ học" icon={<FileText />} description="Gửi đơn cho GVCN và theo dõi trạng thái duyệt">
      {allow === true && <LeaveForm today={overview.data?.today ?? todayISO()} />}
      {allow === false && <Callout tone="neutral">GVCN chưa mở chức năng gửi đơn qua cổng. Vui lòng liên hệ trực tiếp GVCN khi cần xin phép cho con.</Callout>}

      <Card flush>
        <div className="border-b border-border px-4 py-3">
          <SectionTitle count={list.data?.length}>Đơn đã gửi</SectionTitle>
        </div>
        <div className="px-4">
          <QueryBoundary query={list}>
            {(rows) =>
              rows.length === 0 ? (
                <EmptyState size="sm" icon={<FileText />} title="Chưa có đơn xin phép nào" />
              ) : (
                <div className="divide-y divide-border">
                  {rows.map((r) => (
                    <LeaveRequestItem key={r.id} request={r} />
                  ))}
                </div>
              )
            }
          </QueryBoundary>
        </div>
      </Card>
    </PortalPage>
  );
}

type Errors = Partial<Record<'fromDate' | 'toDate' | 'reason', string>>;

function LeaveForm({ today }: { today: string }) {
  const create = useCreatePortalLeaveRequest();
  const toast = useToast();
  const [fromDate, setFromDate] = useState<string | null>(today);
  const [toDate, setToDate] = useState<string | null>(today);
  const [sessions, setSessions] = useState<LeaveSessions>('ca_ngay');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  useSessionGuard(create.error);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const errs: Errors = {};
    if (!fromDate) errs.fromDate = 'Chọn ngày bắt đầu nghỉ';
    if (!toDate) errs.toDate = 'Chọn ngày kết thúc';
    if (!reason.trim()) errs.reason = 'Vui lòng ghi lý do xin nghỉ';
    if (fromDate && toDate && fromDate > toDate) errs.toDate = 'Ngày kết thúc phải từ ngày bắt đầu trở đi';
    else if (fromDate && toDate && diffDays(fromDate, toDate) + 1 > MAX_DAYS) errs.toDate = `Mỗi đơn không quá ${MAX_DAYS} ngày`;
    const parsed = portalLeaveRequestSchema.safeParse({ fromDate, toDate, sessions, reason });
    if (!parsed.success && Object.keys(errs).length === 0) errs.reason = 'Thông tin chưa hợp lệ';
    setErrors(errs);
    if (Object.keys(errs).length || !parsed.success) return;
    try {
      await create.mutateAsync(parsed.data);
      toast.success('Đã gửi đơn xin phép', { description: 'GVCN sẽ xem và duyệt đơn. Trạng thái hiện ở danh sách bên dưới.' });
      setReason('');
      setErrors({});
    } catch (err) {
      if (isFeatureDisabledError(err)) setFormError('GVCN vừa tắt chức năng gửi đơn qua cổng.');
      else setFormError(errorMessage(err));
    }
  };

  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <FilePlus2 className="size-5 text-brand-600" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold">Gửi đơn mới</h2>
      </div>
      <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <DateInput
            label="Từ ngày"
            name="fromDate"
            size="lg"
            required
            value={fromDate}
            onValueChange={(v) => {
              setFromDate(v);
              if (v && (!toDate || toDate < v)) setToDate(v);
            }}
            error={errors.fromDate}
          />
          <DateInput label="Đến ngày" name="toDate" size="lg" required min={fromDate ?? undefined} value={toDate} onValueChange={setToDate} error={errors.toDate} />
        </div>
        <Select<LeaveSessions>
          label="Buổi nghỉ"
          name="sessions"
          size="lg"
          options={SESSION_OPTIONS}
          value={sessions}
          onValueChange={(v) => v && setSessions(v)}
        />
        <Textarea
          label="Lý do"
          name="reason"
          required
          rows={3}
          maxLength={1000}
          showCount
          placeholder="Ví dụ: Con bị sốt, gia đình xin cho con nghỉ để đi khám."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={errors.reason}
          className="text-base"
        />
        {formError && (
          <Callout tone="danger" compact>
            {formError}
          </Callout>
        )}
        <Button type="submit" size="lg" fullWidth leftIcon={<Send />} loading={create.isPending} loadingText="Đang gửi…">
          Gửi đơn cho GVCN
        </Button>
      </form>
    </Card>
  );
}
