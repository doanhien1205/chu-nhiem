import type { DeviceKind, DevicePosition, Gender, Seat, SeatingRoom, StudentRole } from '../../../shared/types';

/** Trạng thái có mặt dùng để tô màu nhân vật/ghế */
export type OccupantStatus = 'present' | 'absent_excused' | 'absent_unexcused' | 'unknown';

/** Thông tin hiển thị của người ngồi tại một chỗ (khoá = seat.id) */
export interface Occupant {
  /** nhãn hiển thị (tên; ở cổng phụ huynh là chữ cái đầu) */
  label: string;
  /** nhãn ngắn trên đầu nhân vật */
  shortLabel?: string;
  gender?: Gender;
  status?: OccupantStatus;
  alert?: 'danger' | 'warning' | null;
  checkedIn?: boolean;
  birthday?: boolean;
  role?: StudentRole;
  /** làm nổi bật (con của phụ huynh / học sinh đang chọn) */
  highlighted?: boolean;
  /** làm mờ (ẩn danh ở cổng phụ huynh) */
  muted?: boolean;
  /** điểm trung bình kì hiện tại (tuỳ chọn, hiện trong tooltip) */
  averageScore?: number | null;
}

export interface Classroom3DDevice {
  id: number;
  name: string;
  kind: DeviceKind;
  position: DevicePosition;
  active: boolean;
}

export type CameraPreset = 'orbit' | 'top' | 'teacher' | 'back';

export interface Classroom3DProps {
  room: SeatingRoom;
  seats: Seat[];
  occupants: Record<string, Occupant>;
  mode: 'teacher' | 'parent';
  selectedSeatId?: string | null;
  onSelectSeat?: (seatId: string | null) => void;
  devices?: Classroom3DDevice[];
  onSelectDevice?: (deviceId: number) => void;
  showLabels?: boolean;
  cameraPreset?: CameraPreset;
  className?: string;
  /** chiều cao khung (px); mặc định 520 */
  height?: number;
}

/** Trả về true nếu trình duyệt hỗ trợ WebGL (để quyết định hiển thị 3D hay sơ đồ 2D) */
export function hasWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
