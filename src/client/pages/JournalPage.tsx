import { UnderConstruction } from '../components/UnderConstruction';
import { PageHeader } from '../components/ui/PageHeader';

/**
 * Sổ chủ nhiệm (/so-chu-nhiem): nhật ký tuần/sinh hoạt lớp/họp phụ huynh, thông báo lớp (gửi Zalo),
 * đơn xin phép (duyệt), sổ đầu bài, tổ chức lớp (ban cán sự, tổ), nhật ký liên lạc. Xem docs/DESIGN.md mục 9.4 và 9.6.
 */
export function JournalPage() {
  return (
    <>
      <PageHeader
        title="Sổ chủ nhiệm"
        description="Nhật ký tuần và sinh hoạt lớp, thông báo gửi phụ huynh, đơn xin phép nghỉ, sổ đầu bài, tổ chức lớp và nhật ký liên lạc."
      />
      <UnderConstruction description="Nhật ký chủ nhiệm, thông báo lớp, duyệt đơn xin phép, sổ đầu bài và tổ chức lớp sẽ sớm có mặt." />
    </>
  );
}
