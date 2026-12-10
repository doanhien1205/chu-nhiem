/** Modal "Cách xét cả năm": bảng 16 tổ hợp HK I × HK II → cả năm (TT22 Điều 8 khoản 2), tính bằng domain conductYear. */
import type { Level4 } from '../../../shared/types';
import { LEVEL4_LABEL, LEVEL4_ORDER } from '../../../shared/labels';
import { conductYear } from '../../../domain';
import { LevelBadge } from '../../components/LevelBadge';
import { Modal } from '../../components/ui';

export interface ConductYearTableModalProps {
  open: boolean;
  onClose: () => void;
}

export function ConductYearTableModal({ open, onClose }: ConductYearTableModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Cách xét kết quả rèn luyện cả năm" description="Thông tư 22/2021/TT-BGDĐT, Điều 8 khoản 2 – 16 tổ hợp học kì I × học kì II" size="md">
      <div className="overflow-x-auto">
        <table className="table-sheet">
          <thead>
            <tr>
              <th className="text-left">HK I ↓ / HK II →</th>
              {LEVEL4_ORDER.map((lv: Level4) => (
                <th key={lv}>{LEVEL4_LABEL[lv]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEVEL4_ORDER.map((hk1: Level4) => (
              <tr key={hk1}>
                <th scope="row" className="bg-surface-muted text-left font-semibold text-fg-muted">
                  {LEVEL4_LABEL[hk1]}
                </th>
                {LEVEL4_ORDER.map((hk2: Level4) => (
                  <td key={hk2}>
                    <LevelBadge level={conductYear(hk1, hk2)} size="sm" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-fg-muted">
        <li>Học kì II có trọng số lớn hơn: HK I Chưa đạt nhưng HK II Tốt → cả năm Khá; HK I Tốt nhưng HK II Chưa đạt → cả năm Chưa đạt.</li>
        <li>Cả năm Chưa đạt → học sinh rèn luyện trong hè (Điều 13); kết quả đánh giá lại (Đạt/Chưa đạt) thay cho kết quả cả năm.</li>
        <li>Rèn luyện cả năm từ Đạt trở lên là một điều kiện để được lên lớp (Điều 12).</li>
      </ul>
    </Modal>
  );
}
