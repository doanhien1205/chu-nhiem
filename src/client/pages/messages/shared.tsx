import { useMemo } from 'react';
import type { Channel, MessageStatus } from '../../../shared/types';
import { TEMPLATE_PLACEHOLDERS } from '../../../shared/constants';
import { MESSAGE_STATUS_LABEL } from '../../../shared/labels';
import { useStudents } from '../../api/hooks';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { normalizePhone } from '../../lib/format';

/** Các tab của trang Tin nhắn (đồng bộ với tham số `?tab=`) */
export type MessagesTab = 'compose' | 'manual' | 'history' | 'templates';
export const MESSAGES_TABS: readonly MessagesTab[] = ['compose', 'manual', 'history', 'templates'];

export function isMessagesTab(v: string | null): v is MessagesTab {
  return v !== null && (MESSAGES_TABS as readonly string[]).includes(v);
}

/** Nhãn kênh ngắn gọn cho ô bảng */
export const CHANNEL_SHORT_LABEL: Record<Channel, string> = {
  mock: 'Giả lập',
  manual: 'Thủ công',
  oa: 'Zalo OA',
  zns: 'ZNS',
};

/** Ghi chú cách hoạt động của từng kênh (hiển thị ở màn soạn tin) */
export const CHANNEL_NOTE: Record<Channel, string> = {
  manual:
    'Tin được đưa vào hàng chờ "Chờ gửi thủ công": bạn mở Zalo cá nhân theo đường dẫn, dán nội dung, gửi rồi bấm "Đã gửi".',
  mock: 'Kênh giả lập (demo): mọi tin được đánh dấu đã gửi ngay, không gửi thật tới phụ huynh.',
  oa: 'Gửi qua Zalo Official Account: phụ huynh phải đã quan tâm OA và tương tác với OA trong 7 ngày gần nhất (miễn phí trong 48 giờ).',
  zns: 'Gửi tin theo mẫu ZNS (ZBS Template Message) tới số điện thoại: mẫu phải được Zalo duyệt, có ánh xạ tham số và tài khoản ZBS còn số dư.',
};

export const MESSAGE_STATUS_TONE: Record<MessageStatus, BadgeTone> = {
  pending: 'info',
  sent: 'success',
  failed: 'danger',
  manual_pending: 'warning',
};

export function MessageStatusBadge({ status, size = 'md' }: { status: MessageStatus; size?: 'sm' | 'md' }) {
  return (
    <Badge tone={MESSAGE_STATUS_TONE[status]} size={size} dot>
      {MESSAGE_STATUS_LABEL[status]}
    </Badge>
  );
}

/** Placeholder máy chủ tự điền từ hồ sơ học sinh / lớp – không cần nhập tay */
export const AUTO_PLACEHOLDERS: ReadonlySet<string> = new Set(['ten_hs', 'ten_ph', 'lop', 'truong', 'nam_hoc', 'hoc_ki', 'gvcn', 'sdt_gvcn', 'ngay']);

export const PLACEHOLDER_LABEL: Record<string, string> = Object.fromEntries(TEMPLATE_PLACEHOLDERS.map((p) => [p.key, p.label]));

export function placeholderLabel(key: string): string {
  return PLACEHOLDER_LABEL[key] ?? key;
}

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/** Danh sách placeholder ({{ten}}) xuất hiện trong nội dung, theo thứ tự xuất hiện, không trùng */
export function extractPlaceholders(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(PLACEHOLDER_RE)) {
    const k = m[1];
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

/** Thay placeholder bằng giá trị; placeholder không có giá trị giữ nguyên */
export function renderTemplate(body: string, params: Record<string, string>): string {
  return body.replace(PLACEHOLDER_RE, (whole: string, key: string) => {
    const v = params[key];
    return v !== undefined && v !== '' ? v : whole;
  });
}

/** Dữ liệu giả để xem trước mẫu tin */
export const SAMPLE_PARAMS: Record<string, string> = {
  ten_hs: 'Nguyễn Văn An',
  ten_ph: 'Nguyễn Văn Bình',
  lop: '7A',
  truong: 'Trường THCS Nguyễn Du',
  nam_hoc: '2026-2027',
  hoc_ki: 'Học kì I',
  gvcn: 'Trần Thị Hoa',
  sdt_gvcn: '0912 345 678',
  ngay: '24/10/2026',
  mon: 'Toán',
  loai_diem: 'ĐĐGgk',
  diem: '4,5',
  noi_dung: 'Đi học muộn 2 lần trong tuần',
  bien_phap: 'Nhắc nhở',
  so_buoi_nghi: '12',
  ket_qua_hoc_tap: 'Khá',
  ket_qua_ren_luyen: 'Tốt',
  bang_diem: 'Toán: 7,5 | Ngữ văn: 6,8 | Tiếng Anh: 8,0',
  nhan_xet: 'Em có tiến bộ, cần chăm chỉ hơn trong học tập.',
};

/** Bỏ các tham số rỗng trước khi gửi lên máy chủ */
export function cleanParams(params: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v.trim() !== '') out[k] = v;
  }
  return out;
}

/** Deep-link mở Zalo cá nhân theo SĐT: https://zalo.me/84xxxxxxxxx */
export function zaloDeepLink(phone: string | null | undefined): string | null {
  const p = normalizePhone(phone);
  if (!/^0\d{9}$/.test(p)) return null;
  return `https://zalo.me/84${p.slice(1)}`;
}

/** Sao chép vào clipboard (có dự phòng cho trình duyệt cũ / http) */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* rơi xuống dự phòng */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Bản đồ id học sinh → họ tên (mọi trạng thái) để hiển thị trong lịch sử/hàng chờ */
export function useStudentNameMap(classId: number): Map<number, string> {
  const students = useStudents(classId, { status: 'all' });
  return useMemo(() => {
    const m = new Map<number, string>();
    for (const s of students.data ?? []) m.set(s.id, s.fullName);
    return m;
  }, [students.data]);
}

/** Chuyển lỗi zod thành map trường → thông báo (lấy lỗi đầu tiên của mỗi trường) */
export function issuesToErrors<K extends string>(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const issue of issues) {
    const k = issue.path[0];
    if (typeof k === 'string' && !(k in out)) out[k as K] = issue.message;
  }
  return out;
}
