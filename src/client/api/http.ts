import type { ApiError } from '../../shared/types';

export const API_BASE = '/api';

/** Tên sự kiện phát ra trên `window` khi máy chủ trả 401 (cần đăng nhập lại). */
export const AUTH_REQUIRED_EVENT = 'auth:required';

export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

export interface ApiInit extends Omit<RequestInit, 'body'> {
  /** Gửi body JSON (tự đặt Content-Type). */
  json?: unknown;
  /** Body thô: FormData (upload) hoặc chuỗi/Blob. Không đặt Content-Type cho FormData. */
  body?: BodyInit | null;
  /** Tham số truy vấn; bỏ qua giá trị null/undefined/''. */
  query?: QueryParams;
  /**
   * Không phát sự kiện `auth:required` khi máy chủ trả 401.
   * Dùng cho cổng phụ huynh (phiên riêng, cookie `cn_portal`) – 401 ở đó chỉ có nghĩa "phụ huynh chưa đăng nhập",
   * không được buộc GVCN đăng nhập lại.
   */
  silent401?: boolean;
}

/** Lỗi API chuẩn hoá – đọc từ body `{ error: { code, message, details } }`. */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isValidationError(): boolean {
    return this.status === 400;
  }
}

export function isApiClientError(e: unknown): e is ApiClientError {
  return e instanceof ApiClientError;
}

/** Thông điệp lỗi dễ đọc cho người dùng từ mọi loại lỗi. */
export function errorMessage(e: unknown, fallback = 'Đã xảy ra lỗi không xác định'): string {
  if (e instanceof ApiClientError) return e.message || fallback;
  if (e instanceof Error) return e.message || fallback;
  if (typeof e === 'string') return e;
  return fallback;
}

/** Tạo chuỗi truy vấn, bỏ qua giá trị rỗng. */
export function buildQuery(params?: QueryParams): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

function joinPath(path: string, query?: QueryParams): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${p}${buildQuery(query)}`;
}

function isApiErrorBody(v: unknown): v is ApiError {
  if (!v || typeof v !== 'object') return false;
  const err = (v as { error?: unknown }).error;
  return !!err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string';
}

const STATUS_MESSAGE: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ',
  401: 'Bạn cần đăng nhập để tiếp tục',
  403: 'Bạn không có quyền thực hiện thao tác này',
  404: 'Không tìm thấy dữ liệu',
  409: 'Dữ liệu bị trùng hoặc xung đột',
  413: 'Tệp quá lớn',
  500: 'Lỗi máy chủ, vui lòng thử lại',
};

async function toError(res: Response): Promise<ApiClientError> {
  let body: unknown = null;
  const text = await res.text().catch(() => '');
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (isApiErrorBody(body)) {
    return new ApiClientError(res.status, body.error.code || `http_${res.status}`, body.error.message, body.error.details);
  }
  const msg = STATUS_MESSAGE[res.status] ?? (text && text.length < 200 ? text : `Lỗi HTTP ${res.status}`);
  return new ApiClientError(res.status, `http_${res.status}`, msg);
}

async function doFetch(path: string, init: ApiInit = {}): Promise<Response> {
  const { json, query, body, headers, silent401, ...rest } = init;
  const h = new Headers(headers);
  h.set('Accept', 'application/json, */*');
  let finalBody: BodyInit | null | undefined = body;
  if (json !== undefined) {
    h.set('Content-Type', 'application/json');
    finalBody = JSON.stringify(json);
  }
  // FormData: để trình duyệt tự đặt Content-Type kèm boundary
  if (finalBody instanceof FormData) h.delete('Content-Type');

  let res: Response;
  try {
    res = await fetch(joinPath(path, query), {
      credentials: 'include',
      ...rest,
      headers: h,
      body: finalBody ?? null,
    });
  } catch (e) {
    throw new ApiClientError(0, 'network_error', 'Không kết nối được máy chủ. Kiểm tra lại kết nối hoặc khởi động lại ứng dụng.', e);
  }

  if (!res.ok) {
    const err = await toError(res);
    if (res.status === 401 && !silent401) {
      window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT, { detail: { path } }));
    }
    throw err;
  }
  return res;
}

/**
 * Gọi API JSON: `api<Student[]>('/classes/1/students')`,
 * `api('/classes', { method: 'POST', json: body })`.
 * Trả `undefined` (ép kiểu T) khi máy chủ không có body (204).
 */
export async function api<T>(path: string, init?: ApiInit): Promise<T> {
  const res = await doFetch(path, init);
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  if (!ct.includes('json')) {
    const text = await res.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }
  return (await res.json()) as T;
}

/** Tải tệp nhị phân (xlsx, pdf…) → Blob. */
export async function apiBlob(path: string, init?: ApiInit): Promise<Blob> {
  const res = await doFetch(path, { ...init, headers: { ...headersToObject(init?.headers), Accept: '*/*' } });
  return res.blob();
}

/** Tải tệp và trả cả tên tệp gợi ý từ Content-Disposition. */
export async function apiDownload(path: string, init?: ApiInit): Promise<{ blob: Blob; filename: string | null }> {
  const res = await doFetch(path, { ...init, headers: { ...headersToObject(init?.headers), Accept: '*/*' } });
  return { blob: await res.blob(), filename: filenameFromDisposition(res.headers.get('content-disposition')) };
}

function headersToObject(h: HeadersInit | undefined): Record<string, string> {
  if (!h) return {};
  if (h instanceof Headers) {
    const o: Record<string, string> = {};
    h.forEach((v, k) => {
      o[k] = v;
    });
    return o;
  }
  if (Array.isArray(h)) return Object.fromEntries(h);
  return { ...h };
}

export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      /* rơi xuống nhánh dưới */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1] ?? null;
}

/** Kích hoạt tải Blob về máy với tên tệp cho trước. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // trì hoãn thu hồi để trình duyệt kịp bắt đầu tải
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Tạo FormData upload một tệp (trường mặc định `file`) kèm các trường phụ. */
export function fileFormData(file: File | Blob, fields?: Record<string, QueryValue>, fieldName = 'file'): FormData {
  const fd = new FormData();
  fd.append(fieldName, file, file instanceof File ? file.name : undefined);
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      if (v === null || v === undefined) continue;
      fd.append(k, String(v));
    }
  }
  return fd;
}
