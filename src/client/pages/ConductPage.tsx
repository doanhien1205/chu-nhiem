/**
 * Trang "Rèn luyện" (/ren-luyen): GVCN xếp mức rèn luyện HK I / HK II (gợi ý từ vi phạm, khen thưởng, chuyên cần
 * chỉ để tham khảo), cả năm suy tự động theo TT22 Điều 8, rèn luyện hè khi cả năm Chưa đạt (Điều 13), nhận xét.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { Info, Save, Undo2, Users } from 'lucide-react';
import { useConduct, useCurrentClass, useSaveConduct } from '../api/hooks';
import { errorMessage, isApiClientError } from '../api/http';
import { Badge, Button, Callout, Card, EmptyState, ErrorState, PageHeader, SkeletonTable, useToast } from '../components/ui';
import { ConductDistribution } from './conduct/ConductDistribution';
import { ConductTable } from './conduct/ConductTable';
import { ConductYearTableModal } from './conduct/ConductYearTableModal';
import { useConductDraft, type SemesterKey } from './conduct/useConductDraft';
import { useUnsavedWarning } from './scores/useUnsavedWarning';

export function ConductPage() {
  const { classId, semester: currentSemester } = useCurrentClass();
  const q = useConduct(classId);
  const draft = useConductDraft(q.data);
  const save = useSaveConduct(classId);
  const toast = useToast();
  const [commentSemester, setCommentSemester] = useState<1 | 2>(currentSemester);
  const [showRules, setShowRules] = useState(false);
  const dirty = draft.dirtyRows > 0;
  useUnsavedWarning(dirty);

  const onSave = async () => {
    const entries = draft.entries;
    const n = draft.dirtyRows;
    if (entries.length === 0) return;
    try {
      await save.mutateAsync(entries);
      draft.reset();
      toast.success(`Đã lưu kết quả rèn luyện của ${n} học sinh`);
    } catch (e) {
      if (isApiClientError(e) && e.code === 'summer_not_applicable') {
        toast.error('Không lưu được kết quả rèn luyện hè', {
          description: 'Chỉ nhập kết quả rèn luyện trong hè cho học sinh có kết quả rèn luyện cả năm Chưa đạt (TT22 Điều 13). Hãy bỏ giá trị ở cột Hè rồi lưu lại.',
        });
      } else {
        toast.error('Không lưu được kết quả rèn luyện', { description: errorMessage(e) });
      }
    }
  };

  const onUndo = () => {
    const n = draft.dirtyRows;
    draft.reset();
    toast.info(`Đã hoàn tác thay đổi của ${n} học sinh`);
  };

  const onApplySuggestions = (sem: SemesterKey) => {
    const n = draft.applySuggestions(sem);
    toast.info(n > 0 ? `Đã ghi gợi ý ${sem === 'hk1' ? 'học kì I' : 'học kì II'} cho ${n} học sinh (chưa lưu)` : 'Chưa có gợi ý nào cho học kì này');
  };

  let content: React.ReactNode;
  if (q.isPending) content = <SkeletonTable rows={10} cols={8} />;
  else if (q.isError) content = <ErrorState title="Không tải được dữ liệu rèn luyện" error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  else if (q.data.length === 0) {
    content = (
      <Card flush>
        <EmptyState
          icon={<Users />}
          title="Lớp chưa có học sinh"
          description="Thêm học sinh vào lớp trước khi xếp mức rèn luyện."
          action={
            <Link to="/hoc-sinh" className="text-sm font-medium">
              Đến danh sách học sinh
            </Link>
          }
        />
      </Card>
    );
  } else {
    content = (
      <>
        <ConductDistribution rows={draft.effective} />
        <Card flush>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
            <p className="text-sm text-fg-muted">
              {draft.effective.length} học sinh · nhận xét đang sửa cho <strong className="text-fg">học kì {commentSemester === 1 ? 'I' : 'II'}</strong>
            </p>
            {dirty && (
              <Badge tone="warning" dot>
                {draft.dirtyRows} học sinh chưa lưu
              </Badge>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" leftIcon={<Undo2 />} onClick={onUndo} disabled={!dirty || save.isPending}>
                Hoàn tác
              </Button>
              <Button size="sm" leftIcon={<Save />} onClick={() => void onSave()} disabled={!dirty} loading={save.isPending} loadingText="Đang lưu…">
                Lưu{dirty ? ` (${draft.dirtyRows})` : ''}
              </Button>
            </div>
          </div>
          <ConductTable
            rows={draft.effective}
            commentSemester={commentSemester}
            onCommentSemesterChange={setCommentSemester}
            disabled={save.isPending}
            onLevelChange={draft.setLevel}
            onCommentChange={draft.setComment}
            onApplySuggestions={onApplySuggestions}
          />
          <p className="border-t border-border px-4 py-2 text-xs text-fg-muted">
            Ô vàng: thay đổi chưa lưu. Gợi ý tính từ điểm thi đua (vi phạm, khen thưởng) – bấm vào gợi ý để dùng cho một học sinh, hoặc "Áp dụng gợi ý" ở tiêu đề cột
            cho cả lớp. Cột Hè chỉ mở khi cả năm Chưa đạt; kết quả cuối thay cho cả năm khi xét lên lớp.
          </p>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Rèn luyện"
        description="Xếp mức rèn luyện HK I, HK II (Tốt / Khá / Đạt / Chưa đạt); cả năm suy tự động theo TT22 Điều 8; rèn luyện hè theo Điều 13."
        actions={
          <Button variant="secondary" size="sm" leftIcon={<Info />} onClick={() => setShowRules(true)}>
            Cách xét cả năm
          </Button>
        }
      />
      <div className="flex flex-col gap-4">
        <Callout tone="info" title="GVCN quyết định mức rèn luyện" compact>
          Theo Thông tư 22/2021 Điều 8, giáo viên chủ nhiệm xếp mức rèn luyện từng học kì dựa trên yêu cầu cần đạt về phẩm chất, năng lực, có tham khảo giáo viên
          bộ môn, cha mẹ học sinh và tự nhận xét của học sinh. Thông tư không đặt ngưỡng số lần vi phạm – gợi ý của ứng dụng (từ vi phạm, điểm trừ thi đua, khen
          thưởng) chỉ để tham khảo. Kết quả cả năm được suy từ hai học kì theo bảng 16 tổ hợp (
          <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => setShowRules(true)}>
            xem cách xét
          </button>
          ).
        </Callout>
        {content}
      </div>
      <ConductYearTableModal open={showRules} onClose={() => setShowRules(false)} />
    </>
  );
}
