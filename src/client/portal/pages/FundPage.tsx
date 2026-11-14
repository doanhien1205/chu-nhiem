import { Info, Wallet } from 'lucide-react';
import type { FundPaymentStatus } from '../../../shared/types';
import { formatDateVN } from '../../../shared/dates';
import { FUND_ITEM_KIND_LABEL, FUND_PAYMENT_STATUS_LABEL, PAYMENT_METHOD_LABEL, formatVND } from '../../../shared/labels';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../lib/cn';
import { usePortalOverview } from '../api';
import { InfoRow, PortalPage } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';
import { fundShortfall } from './OverviewPage';

const STATUS_TONE: Record<FundPaymentStatus, BadgeTone> = { du: 'success', thieu: 'warning', chua: 'danger', mien: 'info' };

export function FundPage() {
  const q = usePortalOverview();
  return (
    <PortalPage title="Quỹ lớp & khoản thu" icon={<Wallet />} description="Các khoản cần nộp của con và số dư quỹ lớp">
      <QueryBoundary query={q}>
        {(data) => {
          if (!data.settings.showFund || !data.fund) return <FeatureHidden what="quỹ lớp" />;
          const fund = data.fund;
          const short = fundShortfall(fund);
          return (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Card padding="sm">
                  <p className="text-xs text-fg-muted">Con còn thiếu</p>
                  <p className={cn('text-xl font-semibold tabular-nums', short.total > 0 ? 'text-danger-600' : 'text-success-700 dark:text-success-200')}>
                    {formatVND(short.total)}
                  </p>
                  <p className="text-xs text-fg-subtle">{short.count ? `${short.count} khoản` : 'Đã nộp đủ'}</p>
                </Card>
                <Card padding="sm">
                  <p className="text-xs text-fg-muted">Số dư quỹ lớp</p>
                  <p className="text-xl font-semibold tabular-nums">{formatVND(fund.classBalance)}</p>
                  <p className="text-xs text-fg-subtle">Công khai, minh bạch</p>
                </Card>
              </div>

              {fund.items.length === 0 ? (
                <Card flush>
                  <EmptyState icon={<Wallet />} title="Chưa có khoản thu nào" />
                </Card>
              ) : (
                fund.items.map((it) => {
                  const remaining = Math.max(0, it.amountDue - it.paid);
                  return (
                    <Card key={it.itemId}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold leading-snug">{it.item.name}</p>
                          <p className="text-xs text-fg-muted">{FUND_ITEM_KIND_LABEL[it.item.kind]}</p>
                        </div>
                        <Badge tone={STATUS_TONE[it.status]} dot>
                          {FUND_PAYMENT_STATUS_LABEL[it.status]}
                        </Badge>
                      </div>
                      <div className="mt-2 divide-y divide-border">
                        <InfoRow label="Mức thu">{formatVND(it.amountDue)}</InfoRow>
                        {it.item.dueDate && <InfoRow label="Hạn nộp">{formatDateVN(it.item.dueDate)}</InfoRow>}
                        <InfoRow label="Đã nộp">{formatVND(it.paid)}</InfoRow>
                        {(it.status === 'chua' || it.status === 'thieu') && (
                          <InfoRow label="Còn thiếu">
                            <span className="text-danger-600">{formatVND(remaining)}</span>
                          </InfoRow>
                        )}
                      </div>
                      {it.item.description && <p className="mt-2 text-sm text-fg-muted">{it.item.description}</p>}
                      {it.payments.length > 0 && (
                        <div className="mt-2 rounded-md bg-surface-muted px-3 py-2">
                          <p className="mb-1 text-xs font-medium text-fg-muted">Các lần nộp</p>
                          <ul className="flex flex-col gap-1 text-sm">
                            {it.payments.map((p) => (
                              <li key={p.id} className="flex justify-between gap-2">
                                <span className="text-fg-muted tabular-nums">
                                  {formatDateVN(p.paidAt)} · {p.exempt ? 'Miễn' : PAYMENT_METHOD_LABEL[p.method]}
                                </span>
                                <span className="font-medium tabular-nums">{p.exempt ? '—' : formatVND(p.amount)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </Card>
                  );
                })
              )}

              <Callout tone="neutral" icon={<Info />}>
                Cổng chỉ để tra cứu, không thu tiền trực tuyến. Vui lòng liên hệ GVCN hoặc thủ quỹ lớp để nộp; nếu thấy chưa khớp, hãy báo GVCN để kiểm tra.
              </Callout>
            </>
          );
        }}
      </QueryBoundary>
    </PortalPage>
  );
}
