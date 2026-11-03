import { UnderConstruction } from '../components/UnderConstruction';
import { PageHeader } from '../components/ui/PageHeader';

/**
 * Sơ đồ lớp 3D (/so-do-lop): chế độ 3D ↔ 2D kéo-thả, tự xếp chỗ, phủ điểm danh/cảnh báo/check-in,
 * panel thiết bị (camera, cảm biến), in sơ đồ. Xem docs/DESIGN.md mục 9.1 và 9.6.
 */
export function SeatingPage() {
  return (
    <>
      <PageHeader
        title="Sơ đồ lớp"
        description="Sơ đồ chỗ ngồi 3D/2D, tự xếp chỗ, phủ trạng thái điểm danh – cảnh báo – check-in và thiết bị trong lớp."
      />
      <UnderConstruction description="Sơ đồ lớp 3D, kéo-thả chỗ ngồi, tự xếp chỗ và panel thiết bị sẽ sớm có mặt." />
    </>
  );
}
