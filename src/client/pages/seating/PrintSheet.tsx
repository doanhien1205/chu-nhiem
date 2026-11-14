/** Bản in sơ đồ 2D (chỉ hiện khi in: `.print-only`), kèm tên lớp, tên sơ đồ, ngày. */
import type { SeatingLayout, Student } from '../../../shared/types';
import { Classroom2D, type Occupant } from '../../components/classroom3d';
import { formatWeekdayDate } from '../../lib/format';

export function PrintSheet({
  className,
  schoolYear,
  layout,
  occupants,
  unseated,
  today,
}: {
  className: string;
  schoolYear: string;
  layout: SeatingLayout;
  occupants: Record<string, Occupant>;
  unseated: ReadonlyArray<Student>;
  today: string;
}) {
  // bản in: chỉ tên, không phủ trạng thái
  const plain: Record<string, Occupant> = Object.fromEntries(Object.entries(occupants).map(([k, o]) => [k, { label: o.label, shortLabel: o.label }]));
  return (
    <div className="print-only">
      <div className="mb-3 text-center">
        <h1 className="text-xl font-bold">SƠ ĐỒ CHỖ NGỒI LỚP {className.toUpperCase()}</h1>
        <p className="text-sm">
          Năm học {schoolYear} · {layout.name} · {formatWeekdayDate(today)}
        </p>
      </div>
      <Classroom2D room={layout.room} seats={layout.seats} occupants={plain} mode="teacher" showLabels compact className="print-avoid-break" />
      {unseated.length > 0 && <p className="mt-3 text-sm">Chưa xếp chỗ: {unseated.map((s) => s.fullName).join(', ')}.</p>}
      <div className="mt-8 flex justify-end pr-10 text-sm">
        <div className="text-center">
          <p>Giáo viên chủ nhiệm</p>
          <p className="mt-14 italic">(Ký, ghi rõ họ tên)</p>
        </div>
      </div>
    </div>
  );
}
