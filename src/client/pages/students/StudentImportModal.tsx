import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Download, Upload } from 'lucide-react';
import type { ImportResult } from '../../../shared/types';
import * as ep from '../../api/endpoints';
import { useImportStudents } from '../../api/hooks';
import { downloadBlob, errorMessage } from '../../api/http';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { StatCard } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { useToast } from '../../components/ui/Toast';
import { formatNumber } from '../../lib/format';

export interface StudentImportModalProps {
  open: boolean;
  onClose: () => void;
  classId: number;
}

const ACCEPT = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, 0)} KB`;
  return `${formatNumber(bytes / (1024 * 1024), 1)} MB`;
}

/** Modal nhập danh sách học sinh từ Excel: tải mẫu → chọn tệp .xlsx → kết quả (thêm/cập nhật/bỏ qua/lỗi theo dòng). */
export function StudentImportModal({ open, onClose, classId }: StudentImportModalProps) {
  const qc = useQueryClient();
  const importMut = useImportStudents(classId);
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const close = () => {
    if (importMut.isPending) return;
    reset();
    onClose();
  };

  const pickFile = (f: File | null) => {
    setError(null);
    setResult(null);
    if (f && !/\.xlsx$/i.test(f.name)) {
      setFile(null);
      setError('Chỉ hỗ trợ tệp Excel định dạng .xlsx');
      return;
    }
    setFile(f);
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      const blob = await ep.getStudentImportTemplate();
      downloadBlob(blob, 'Mau_DanhSachHocSinh.xlsx');
    } catch (e) {
      toast.error('Không tải được tệp mẫu', { description: errorMessage(e) });
    } finally {
      setDownloading(false);
    }
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    try {
      const r = await importMut.mutateAsync(file);
      setResult(r);
      // chi tiết học sinh (kèm phụ huynh) nằm ngoài classScope → huỷ riêng
      await qc.invalidateQueries({ queryKey: ['students'] });
      if (r.errors.length === 0) {
        toast.success('Nhập danh sách thành công', { description: `Thêm mới ${r.created}, cập nhật ${r.updated}, bỏ qua ${r.skipped}.` });
      } else {
        toast.warning(`Nhập xong, có ${r.errors.length} dòng lỗi`, { description: `Thêm mới ${r.created}, cập nhật ${r.updated}.` });
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Nhập học sinh từ Excel"
      description="Tệp theo mẫu: mỗi dòng một học sinh, kèm phụ huynh. Học sinh trùng mã sẽ được cập nhật."
      footer={
        result ? (
          <>
            <Button variant="secondary" onClick={reset}>
              Nhập tệp khác
            </Button>
            <Button onClick={close}>Đóng</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={importMut.isPending}>
              Huỷ
            </Button>
            <Button onClick={() => void run()} disabled={!file} loading={importMut.isPending} loadingText="Đang nhập…" leftIcon={<Upload />}>
              Nhập danh sách
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Thêm mới" value={result.created} tone="success" />
            <StatCard label="Cập nhật" value={result.updated} tone="brand" />
            <StatCard label="Bỏ qua" value={result.skipped} tone="neutral" hint="dòng trống / trùng" />
          </div>
          {result.errors.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium text-danger-700">Các dòng lỗi ({result.errors.length}) – sửa trong tệp rồi nhập lại:</p>
              <Table dense wrapperClassName="max-h-72">
                <Thead>
                  <tr>
                    <Th numeric style={{ width: 72 }}>
                      Dòng
                    </Th>
                    <Th>Lỗi</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {result.errors.map((e, i) => (
                    <Tr key={`${e.row}-${i}`}>
                      <Td numeric>{e.row > 0 ? e.row : '—'}</Td>
                      <Td>{e.message}</Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
          ) : (
            <Callout tone="success" compact>
              Không có dòng lỗi.
            </Callout>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/50 p-3">
            <div className="flex items-start gap-2.5 text-sm">
              <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-success-600" aria-hidden="true" />
              <div>
                <p className="font-medium">Bước 1 · Tải tệp mẫu</p>
                <p className="text-xs text-fg-muted">Điền thông tin theo đúng cột trong mẫu (Họ và tên là bắt buộc).</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" leftIcon={<Download />} onClick={() => void downloadTemplate()} loading={downloading}>
              Tải mẫu
            </Button>
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium">Bước 2 · Chọn tệp .xlsx đã điền</p>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-6 text-center text-sm transition-colors hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-brand-950/30">
              <Upload className="size-6 text-fg-subtle" aria-hidden="true" />
              {file ? (
                <span>
                  <span className="font-medium text-fg">{file.name}</span>
                  <span className="ml-1 text-xs text-fg-muted">({fileSize(file.size)})</span>
                </span>
              ) : (
                <span className="text-fg-muted">Bấm để chọn tệp Excel (.xlsx)</span>
              )}
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                disabled={importMut.isPending}
              />
            </label>
          </div>

          {error && (
            <Callout tone="danger" title="Không nhập được" compact>
              {error}
            </Callout>
          )}
        </div>
      )}
    </Modal>
  );
}
