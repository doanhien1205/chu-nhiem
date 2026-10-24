import { Link } from 'react-router';
import { Settings } from 'lucide-react';
import type { AlertThresholds } from '../../../shared/types';
import { Callout } from '../../components/ui/Callout';
import { formatScore } from '../../../shared/labels';

/** Giải thích các ngưỡng cảnh báo đang áp dụng (từ Cài đặt). */
export function ThresholdsCallout({ thresholds }: { thresholds: AlertThresholds | undefined }) {
  const t = thresholds;
  return (
    <Callout
      tone="neutral"
      title="Ngưỡng cảnh báo đang áp dụng"
      compact
      actions={
        <Link to="/cai-dat" className="inline-flex items-center gap-1 text-sm font-medium">
          <Settings className="size-4" aria-hidden="true" />
          Điều chỉnh trong Cài đặt
        </Link>
      }
    >
      {!t ? (
        <p>Đang tải cấu hình…</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
          <li>
            Điểm thành phần &lt; <strong>{formatScore(t.lowScore)}</strong> → Cảnh báo; &lt; <strong>{formatScore(t.dangerScore)}</strong> → Nguy cơ cao.
          </li>
          <li>
            ĐTB môn học kì / cả năm &lt; <strong>{formatScore(t.lowScore)}</strong> → Nguy cơ cao.
          </li>
          <li>Môn nhận xét bị CĐ; mức học tập hiện tại Chưa đạt (hoặc Đạt nhờ điều chỉnh).</li>
          <li>
            Nghỉ học ≥ <strong>{t.absenceInfo}</strong> / <strong>{t.absenceWarning}</strong> / <strong>{t.absenceDanger}</strong> buổi → Lưu ý / Cảnh báo / Nguy cơ cao; ≥{' '}
            <strong>{t.absenceLimit}</strong> buổi: không được lên lớp (TT22 Điều 12).
          </li>
          <li>
            Nghỉ không phép ≥ <strong>{t.unexcusedIn30Days}</strong> buổi trong 30 ngày.
          </li>
          <li>
            ≥ <strong>{t.violationsIn30Days}</strong> vi phạm trong 30 ngày, hoặc cùng một lỗi ≥ <strong>{t.sameViolationIn30Days}</strong> lần; vi phạm mức độ 3 → Nguy cơ cao.
          </li>
          <li>
            Điểm thi đua cá nhân học kì giảm ≥ <strong>{t.conductPointsDrop}</strong> điểm.
          </li>
        </ul>
      )}
    </Callout>
  );
}
