/**
 * Chế độ "Theo môn": thống kê + thanh hành động (Lưu / Hoàn tác / Điền 0) + lưới nhập điểm.
 * Bản nháp nằm trong useScoreGrid; chỉ gửi các ô đã đổi khi Lưu.
 */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ListChecks, Save, Undo2, Users } from 'lucide-react';
import type { Semester, Subject } from '../../../shared/types';
import { formatScore } from '../../../shared/labels';
import { useSaveScores, useScoreSheet } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, SkeletonTable, useToast } from '../../components/ui';
import { cn } from '../../lib/cn';
import { semesterLabel } from '../../lib/semester';
import { liveStats, parseCellText, parsePasteGrid } from './gridModel';
import { ScoreGrid } from './ScoreGrid';
import { useScoreGrid, type CellChange } from './useScoreGrid';

export interface SubjectSheetViewProps {
  classId: number;
  subject: Subject;
  semester: Semester;
  /** Báo cho trang cha biết còn thay đổi chưa lưu hay không */
  onDirtyChange: (dirty: boolean) => void;
}

export function SubjectSheetView({ classId, subject, semester, onDirtyChange }: SubjectSheetViewProps) {
  const sheetQ = useScoreSheet(classId, subject.id, semester);
  const grid = useScoreGrid(sheetQ.data);
  const save = useSaveScores(classId);
  const qc = useQueryClient();
  const toast = useToast();
  const [confirmFill, setConfirmFill] = useState(false);
  const dirty = grid.dirtyCount > 0;
  const isScore = subject.kind === 'score';

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const onSave = async () => {
    const entries = grid.entries;
    if (entries.length === 0) return;
    try {
      await save.mutateAsync(entries);
      grid.reset();
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.scoresScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.classScope(classId) }),
      ]);
      toast.success(`Đã lưu ${entries.length} ô điểm`, { description: `${subject.name} – ${semesterLabel(semester)}` });
    } catch (e) {
      toast.error('Không lưu được điểm', { description: errorMessage(e) });
    }
  };

  const onUndo = () => {
    const n = grid.dirtyCount;
    grid.reset();
    toast.info(`Đã hoàn tác ${n} ô chưa lưu`);
  };

  const onFill = () => {
    const n = grid.fillMissing();
    setConfirmFill(false);
    toast.info(n > 0 ? `Đã điền ${isScore ? '0' : 'CĐ'} vào ${n} ô thiếu (chưa lưu)` : 'Không có ô thiếu');
  };

  const onPasteGrid = (r0: number, c0: number, text: string) => {
    const lines = parsePasteGrid(text);
    const changes: CellChange[] = [];
    let invalid = 0;
    let exempt = 0;
    lines.forEach((line, i) => {
      const dr = grid.rows[r0 + i];
      if (!dr) return;
      if (dr.row.exempt) {
        exempt += 1;
        return;
      }
      line.forEach((cell, j) => {
        const col = grid.columns[c0 + j];
        if (!col || cell.trim() === '') return;
        const res = parseCellText(subject.kind, cell);
        if (!res.ok) {
          invalid += 1;
          return;
        }
        changes.push({ studentId: dr.row.studentId, col, value: res.value });
      });
    });
    grid.setCells(changes);
    if (changes.length === 0 && invalid === 0) {
      toast.info('Không có ô nào được dán');
      return;
    }
    const parts = [`Đã dán ${changes.length} ô`];
    if (invalid > 0) parts.push(`bỏ qua ${invalid} ô không hợp lệ`);
    if (exempt > 0) parts.push(`bỏ qua ${exempt} học sinh miễn`);
    toast.info(`${parts.join(', ')} (chưa lưu)`);
  };

  const onInvalid = (message: string) => toast.error('Điểm không hợp lệ', { description: message, id: 'score-invalid', duration: 4000 });

  if (sheetQ.isPending) return <SkeletonTable rows={10} cols={8} />;
  if (sheetQ.isError) {
    return <ErrorState title="Không tải được bảng điểm" error={sheetQ.error} onRetry={() => void sheetQ.refetch()} retrying={sheetQ.isFetching} />;
  }
  if (sheetQ.data.rows.length === 0) {
    return (
      <Card flush>
        <EmptyState
          icon={<Users />}
          title="Lớp chưa có học sinh"
          description="Thêm học sinh vào lớp trước khi nhập điểm."
          action={
            <Link to="/hoc-sinh" className="text-sm font-medium">
              Đến danh sách học sinh
            </Link>
          }
        />
      </Card>
    );
  }

  const live = liveStats(grid.rows);
  const saved = sheetQ.data.stats;
  const stats = dirty ? live : { ...live, count: saved.count, averageOfAverages: saved.averageOfAverages, below5: saved.below5, ge8: saved.ge8 };
  const missingCount = grid.rows.reduce((n, r) => n + (r.row.exempt ? 0 : r.values.filter((v) => v === null).length), 0);

  return (
    <Card flush className={cn(sheetQ.isFetching && !sheetQ.isPending && 'opacity-90')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Stat label="Sĩ số" value={stats.count} />
          {isScore ? (
            <>
              <Stat label="TB môn" value={stats.averageOfAverages === null ? '–' : formatScore(stats.averageOfAverages)} />
              <Stat label="Dưới 5,0" value={stats.below5} tone={stats.below5 > 0 ? 'danger' : undefined} />
              <Stat label="Từ 8,0" value={stats.ge8} tone={stats.ge8 > 0 ? 'success' : undefined} />
            </>
          ) : (
            <>
              <Stat label="Đạt" value={live.dCount} tone={live.dCount > 0 ? 'success' : undefined} />
              <Stat label="Chưa đạt" value={live.cdCount} tone={live.cdCount > 0 ? 'danger' : undefined} />
            </>
          )}
          <Stat label="Chưa đủ điểm" value={live.incomplete} tone={live.incomplete > 0 ? 'warning' : undefined} />
          {dirty && (
            <Badge tone="warning" dot>
              {grid.dirtyCount} ô chưa lưu
            </Badge>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<ListChecks />}
            onClick={() => setConfirmFill(true)}
            disabled={missingCount === 0 || save.isPending}
            title="TT22 Điều 7 khoản 5: không kiểm tra bù → 0 điểm / Chưa đạt"
          >
            Điền {isScore ? '0' : 'CĐ'} cho ô thiếu
          </Button>
          <Button size="sm" variant="secondary" leftIcon={<Undo2 />} onClick={onUndo} disabled={!dirty || save.isPending}>
            Hoàn tác
          </Button>
          <Button size="sm" leftIcon={<Save />} onClick={() => void onSave()} disabled={!dirty} loading={save.isPending} loadingText="Đang lưu…">
            Lưu{dirty ? ` (${grid.dirtyCount})` : ''}
          </Button>
        </div>
      </div>

      <ScoreGrid
        subject={subject}
        columns={grid.columns}
        rows={grid.rows}
        disabled={save.isPending}
        onCellChange={grid.setCell}
        onPasteGrid={onPasteGrid}
        onInvalid={onInvalid}
      />

      <p className="border-t border-border px-4 py-2 text-xs text-fg-muted">
        {isScore ? (
          <>
            Nhập điểm 0–10 (một chữ số thập phân, chấp nhận "7,5" hoặc "7.5"). <kbd>Enter</kbd>/<kbd>↓</kbd> xuống, <kbd>↑</kbd> lên, <kbd>Tab</kbd> sang ô kế,{' '}
            <kbd>Esc</kbd> huỷ; dán cả khối từ Excel vào ô đầu tiên để điền hàng loạt. Ô vàng: chưa lưu; ô đỏ: dưới 5,0; ô nền vàng nhạt: còn thiếu.
          </>
        ) : (
          <>
            Bấm ô để chuyển — → Đ → CĐ; phím <kbd>D</kbd> = Đ, <kbd>C</kbd> = CĐ, <kbd>Delete</kbd> xoá; <kbd>Enter</kbd>/<kbd>↑</kbd>/<kbd>↓</kbd> di chuyển. Kết quả học kì Đ khi đủ số lần
            đánh giá và tất cả đều Đ (TT22 Điều 9).
          </>
        )}
      </p>

      <ConfirmDialog
        open={confirmFill}
        title={`Điền ${isScore ? '0 điểm' : 'Chưa đạt'} cho ${missingCount} ô còn thiếu?`}
        description={
          'Theo TT22 Điều 7 khoản 5, học sinh không tham gia kiểm tra, đánh giá đủ số lần mà không kiểm tra bù sẽ nhận 0 điểm (môn nhận xét: Chưa đạt). ' +
          'Thao tác này chỉ ghi vào bản nháp – bạn vẫn cần bấm Lưu, và có thể Hoàn tác.'
        }
        confirmLabel="Điền vào bản nháp"
        onConfirm={onFill}
        onCancel={() => setConfirmFill(false)}
      />
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: 'danger' | 'success' | 'warning' }) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
      <span className="text-xs text-fg-muted">{label}</span>
      <span
        className={cn(
          'font-semibold tabular-nums',
          tone === 'danger' && 'text-danger-600',
          tone === 'success' && 'text-success-700 dark:text-success-200',
          tone === 'warning' && 'text-warning-700 dark:text-warning-100',
        )}
      >
        {value}
      </span>
    </span>
  );
}
