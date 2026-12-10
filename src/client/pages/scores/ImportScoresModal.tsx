/**
 * Modal "Nhập Excel": chọn tệp .xlsx → POST /classes/:id/scores/import (kèm học kì) → hiển thị ImportResult.
 */
import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Upload } from 'lucide-react';
import type { ImportResult, Semester } from '../../../shared/types';
import * as ep from '../../api/endpoints';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { Button, Callout, Modal } from '../../components/ui';
import { semesterLabel } from '../../lib/semester';

export interface ImportScoresModalProps {
  open: boolean;
  onClose: () => void;
  classId: number;
  semester: Semester;
  /** Tải mẫu nhập điểm (nút phụ trong modal) */
  onDownloadTemplate?: () => void;
}

export function ImportScoresModal({ open, onClose, classId, semester, onDownloadTemplate }: ImportScoresModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const importM = useMutation({
    mutationFn: (f: File) => ep.importScores(classId, f, semester),
    onSuccess: async (res) => {
      setResult(res);
      setError(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.scoresScope(classId) }),
        qc.invalidateQueries({ queryKey: keys.classScope(classId) }),
      ]);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const close = () => {
    if (importM.isPending) return;
    reset();
    onClose();
  };

  const hasErrors = !!result && result.errors.length > 0;

  return (
    <Modal
      open={open}
      onClose={close}
      title="Nhập điểm từ Excel"
      description={`Học kì áp dụng: ${semesterLabel(semester)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={importM.isPending}>
            {result ? 'Đóng' : 'Huỷ'}
          </Button>
          {result ? (
            <Button variant="secondary" onClick={reset} leftIcon={<Upload />}>
              Nhập tệp khác
            </Button>
          ) : (
            <Button onClick={() => file && importM.mutate(file)} disabled={!file} loading={importM.isPending} loadingText="Đang nhập…" leftIcon={<Upload />}>
              Nhập điểm
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!result && (
          <>
            <Callout tone="info" compact>
              Dùng tệp .xlsx theo mẫu của ứng dụng (mỗi môn một sheet, hoặc sheet tổng). Điểm ghi số 0–10 với tối đa một chữ số thập phân; môn nhận xét ghi Đ
              hoặc CĐ. Ô trống được bỏ qua, ô có giá trị sẽ ghi đè điểm hiện có.
              {onDownloadTemplate && (
                <>
                  {' '}
                  <button type="button" className="font-medium text-brand-600 hover:underline" onClick={onDownloadTemplate}>
                    Tải mẫu nhập điểm
                  </button>
                  .
                </>
              )}
            </Callout>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-8 text-center hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-950/30">
              <FileSpreadsheet className="size-8 text-fg-subtle" aria-hidden="true" />
              <span className="text-sm font-medium">{file ? file.name : 'Chọn tệp .xlsx'}</span>
              <span className="text-xs text-fg-muted">{file ? `${(file.size / 1024).toFixed(0)} KB` : 'Bấm để chọn tệp từ máy'}</span>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
            </label>
            {error && (
              <Callout tone="danger" title="Nhập không thành công" compact>
                {error}
              </Callout>
            )}
          </>
        )}

        {result && (
          <>
            <Callout tone={hasErrors ? 'warning' : 'success'} title={hasErrors ? 'Đã nhập, có dòng bị lỗi' : 'Nhập điểm thành công'}>
              Tạo mới {result.created} · cập nhật {result.updated} · bỏ qua {result.skipped}
              {hasErrors ? ` · ${result.errors.length} dòng lỗi` : ''}.
            </Callout>
            {hasErrors && (
              <div className="max-h-64 overflow-auto rounded-lg border border-border scrollbar-thin">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-surface-muted text-xs font-semibold text-fg-muted uppercase">
                    <tr>
                      <th className="px-3 py-1.5 text-left">Dòng</th>
                      <th className="px-3 py-1.5 text-left">Lỗi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {result.errors.map((er, i) => (
                      <tr key={`${er.row}-${i}`}>
                        <td className="px-3 py-1.5 tabular-nums text-fg-muted">{er.row}</td>
                        <td className="px-3 py-1.5">{er.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
