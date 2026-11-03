/** Đường dẫn các trang của cổng phụ huynh (`/phu-huynh/*`). */
export const PORTAL_BASE = '/phu-huynh';

export const PORTAL_PATHS = {
  home: PORTAL_BASE,
  seating: `${PORTAL_BASE}/cho-ngoi`,
  scores: `${PORTAL_BASE}/hoc-tap`,
  attendance: `${PORTAL_BASE}/chuyen-can`,
  fund: `${PORTAL_BASE}/quy`,
  announcements: `${PORTAL_BASE}/thong-bao`,
  leave: `${PORTAL_BASE}/xin-phep`,
  feedback: `${PORTAL_BASE}/gop-y`,
} as const;

/** Tiêu đề tài liệu cố định của cổng. */
export const PORTAL_TITLE = 'Cổng phụ huynh – Sổ chủ nhiệm';

/** Tham số `?next=` chỉ được phép trỏ vào trong cổng (tránh chuyển hướng ra ngoài). */
export function safeNext(next: string | null | undefined): string {
  if (!next) return PORTAL_BASE;
  if (next === PORTAL_BASE || next.startsWith(`${PORTAL_BASE}/`)) return next;
  return PORTAL_BASE;
}

/** Đường dẫn trang đăng nhập kèm `?next=` để quay lại sau khi đăng nhập. */
export function loginPathWithNext(pathname: string, search = ''): string {
  const target = `${pathname}${search}`;
  if (target === PORTAL_BASE || target === `${PORTAL_BASE}/`) return PORTAL_BASE;
  return `${PORTAL_BASE}?next=${encodeURIComponent(target)}`;
}
