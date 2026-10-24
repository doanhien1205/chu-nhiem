import { PageHeader } from '../components/ui/PageHeader';
import { UnderConstruction } from '../components/UnderConstruction';

export function ScoresPage() {
  return (
    <>
      <PageHeader title="Bảng điểm" description="Nhập điểm theo môn và học kì (ĐĐGtx, ĐĐGgk, ĐĐGck), tự tính ĐTBmhk theo TT22." />
      <UnderConstruction description="Lưới nhập điểm với phím mũi tên, dán từ Excel, tô đỏ điểm dưới 5 và tính ĐTBmhk tự động đang được xây dựng." />
    </>
  );
}
