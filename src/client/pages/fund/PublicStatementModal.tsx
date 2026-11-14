import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Copy, MessageCircle, RefreshCw } from 'lucide-react';
import * as ep from '../../api/endpoints';
import { keys } from '../../api/keys';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/ui/Callout';
import { DateInput } from '../../components/ui/DateInput';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../components/ui/Toast';
import { useCurrentClass } from '../../providers/ClassContext';
import { copyText, messageLink } from './common';

/** "Công khai quỹ": chọn khoảng ngày → nội dung công khai từ máy chủ → sao chép / gửi Zalo cho mọi phụ huynh. */
export function PublicStatementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { classId, classInfo, today } = useCurrentClass();
  const toast = useToast();
  const navigate = useNavigate();
  const defaultFrom = classInfo.hk1Start;
  const defaultTo = today < defaultFrom ? defaultFrom : today;
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const invalid = !from || !to || from > to;

  const query = useQuery({
    queryKey: [...keys.fundScope(classId), 'public-statement', { from, to }],
    queryFn: () => ep.getFundPublicStatement(classId, from, to),
    enabled: open && !invalid,
  });
  const text = query.data?.text ?? '';

  const onCopy = async () => {
    if (!text) return;
    if (await copyText(text)) toast.success('Đã sao chép nội dung công khai quỹ');
    else toast.error('Trình duyệt không cho phép sao chép', { description: 'Hãy bôi đen nội dung và sao chép thủ công.' });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Công khai quỹ lớp"
      description="Tổng thu, tổng chi, số dư và các khoản chi lớn trong kì – gửi tới phụ huynh để minh bạch quỹ."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button variant="secondary" leftIcon={<Copy />} onClick={() => void onCopy()} disabled={!text}>
            Sao chép
          </Button>
          <Button leftIcon={<MessageCircle />} disabled={!text} onClick={() => navigate(messageLink(text, { all: true }))}>
            Gửi Zalo cho phụ huynh
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <DateInput label="Từ ngày" value={from} max={to} onValueChange={(v) => setFrom(v ?? '')} error={!from ? 'Chọn ngày' : undefined} />
          <DateInput
            label="Đến ngày"
            value={to}
            min={from}
            onValueChange={(v) => setTo(v ?? '')}
            error={!to ? 'Chọn ngày' : from > to ? 'Phải sau ngày bắt đầu' : undefined}
          />
          <Button
            variant="ghost"
            leftIcon={<RefreshCw />}
            onClick={() => {
              setFrom(defaultFrom);
              setTo(defaultTo);
            }}
          >
            Từ đầu HK I
          </Button>
        </div>
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} compact />
        ) : query.isPending && !invalid ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <Textarea
            label="Nội dung công khai"
            readOnly
            rows={14}
            value={text}
            className="font-mono text-[13px]"
            hint="Nội dung chỉ đọc. Bấm “Gửi Zalo cho phụ huynh” để mở trang Tin nhắn với mẫu Thông báo chung, chọn sẵn mọi phụ huynh."
          />
        )}
      </div>
    </Modal>
  );
}
