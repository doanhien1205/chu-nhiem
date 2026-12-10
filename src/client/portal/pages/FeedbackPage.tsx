import { useState, type FormEvent } from 'react';
import { CircleCheck, MessageSquareText, Send } from 'lucide-react';
import { portalFeedbackSchema } from '../../../shared/schemas';
import { errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { usePortalFeedback, usePortalOverview } from '../api';
import { PortalPage } from '../components/PortalPage';
import { FeatureHidden, QueryBoundary } from '../components/QueryBoundary';
import { isFeatureDisabledError, useSessionGuard } from '../components/useSessionGuard';

export function FeedbackPage() {
  const overview = usePortalOverview();
  return (
    <PortalPage title="Góp ý cho GVCN" icon={<MessageSquareText />} description="Trao đổi, phản ánh hoặc đề xuất với giáo viên chủ nhiệm">
      <QueryBoundary query={overview}>{(data) => (data.settings.allowFeedback ? <FeedbackForm /> : <FeatureHidden what="mục góp ý" />)}</QueryBoundary>
    </PortalPage>
  );
}

function FeedbackForm() {
  const send = usePortalFeedback();
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useSessionGuard(send.error);

  if (sent) {
    return (
      <Card flush>
        <EmptyState
          icon={<CircleCheck className="text-success-600" />}
          title="GVCN đã nhận được góp ý của gia đình"
          description="Cảm ơn phụ huynh. GVCN sẽ xem và phản hồi qua điện thoại hoặc Zalo khi cần."
          action={
            <Button variant="secondary" size="lg" onClick={() => setSent(false)}>
              Gửi góp ý khác
            </Button>
          }
        />
      </Card>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = portalFeedbackSchema.safeParse({ subject, content });
    if (!content.trim()) {
      setContentError('Vui lòng nhập nội dung góp ý');
      return;
    }
    if (!parsed.success) {
      setContentError('Nội dung chưa hợp lệ (tối đa 4000 ký tự)');
      return;
    }
    setContentError(null);
    try {
      await send.mutateAsync(parsed.data);
      setSubject('');
      setContent('');
      setSent(true);
    } catch (err) {
      setError(isFeatureDisabledError(err) ? 'GVCN vừa tắt mục góp ý trên cổng.' : errorMessage(err));
    }
  };

  return (
    <Card>
      <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3">
        <Input
          label="Chủ đề"
          name="subject"
          size="lg"
          maxLength={200}
          placeholder="Ví dụ: Về việc học môn Toán của con"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          hint="Không bắt buộc"
        />
        <Textarea
          label="Nội dung"
          name="content"
          required
          rows={6}
          maxLength={4000}
          showCount
          placeholder="Gia đình muốn trao đổi với GVCN…"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (contentError) setContentError(null);
          }}
          error={contentError}
          className="text-base"
        />
        {error && (
          <Callout tone="danger" compact>
            {error}
          </Callout>
        )}
        <Button type="submit" size="lg" fullWidth leftIcon={<Send />} loading={send.isPending} loadingText="Đang gửi…">
          Gửi góp ý
        </Button>
        <p className="text-xs text-fg-muted">Góp ý được lưu vào sổ liên lạc của GVCN, chỉ GVCN xem được.</p>
      </form>
    </Card>
  );
}
