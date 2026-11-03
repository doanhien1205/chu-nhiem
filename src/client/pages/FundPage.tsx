import { UnderConstruction } from '../components/UnderConstruction';
import { PageHeader } from '../components/ui/PageHeader';

/**
 * Quỹ lớp (/quy-lop): tổng quan số dư, khoản thu & ma trận nộp tiền, sổ quỹ thu/chi, báo cáo,
 * xuất Excel, công khai quỹ qua Zalo. Xem docs/DESIGN.md mục 9.2 và 9.6.
 */
export function FundPage() {
  return (
    <>
      <PageHeader
        title="Quỹ lớp"
        description="Số dư, các khoản thu và tình trạng nộp tiền của từng học sinh, sổ quỹ thu/chi, xuất Excel và công khai quỹ cho phụ huynh."
      />
      <UnderConstruction description="Tổng quan quỹ, ma trận nộp tiền, sổ quỹ thu/chi và báo cáo sẽ sớm có mặt." />
    </>
  );
}
