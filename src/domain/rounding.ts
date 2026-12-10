/**
 * Làm tròn điểm theo TT22/2021: điểm số lấy đến 1 chữ số thập phân, làm tròn "nửa lên" (half-up).
 * Mọi phép tính quy về số nguyên (phần mười / phần tỉ) để tránh sai số dấu phẩy động
 * (vd 8.45 được máy lưu là 8.4499999…, nếu dùng toFixed sẽ cho 8.4 thay vì 8.5).
 */

/** Thang "mịn" dùng để chụp giá trị thập phân mà người dùng nhập (độ phân giải 1e-9). */
const FINE_SCALE = 1e9;

function assertFinite(v: number, fn: string): void {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new RangeError(`${fn}: giá trị không hợp lệ (${String(v)})`);
  }
}

/**
 * Đổi điểm (≤ 1 chữ số thập phân) sang số nguyên phần mười: 6.3 → 63, 10 → 100, 0 → 0.
 * An toàn với sai số nhị phân (6.3 × 10 = 63.00000000000001 → 63).
 * Nếu đầu vào có nhiều hơn 1 chữ số thập phân thì được làm tròn về phần mười gần nhất (Math.round).
 */
export function toTenths(v: number): number {
  assertFinite(v, 'toTenths');
  return Math.round(v * 10);
}

/** Đổi ngược phần mười sang điểm: 63 → 6.3. */
export function fromTenths(tenths: number): number {
  assertFinite(tenths, 'fromTenths');
  return tenths / 10;
}

/**
 * Làm tròn nửa lên đến 1 chữ số thập phân: 6.25 → 6.3; 6.35 → 6.4; 7.449 → 7.4; 8.45 → 8.5; 1.005 → 1.0.
 *
 * Thuật toán: đưa về số nguyên phần tỉ `Math.round(v · 1e9)` (chụp đúng giá trị thập phân người dùng
 * mong muốn, vì sai số nhị phân của double nhỏ hơn 1e-9 rất nhiều) rồi chia nguyên theo công thức
 * floor((x + 5·10⁷) / 10⁸). Giá trị âm được làm tròn đối xứng (xa 0). Không dùng toFixed.
 */
export function roundHalfUp1(v: number): number {
  assertFinite(v, 'roundHalfUp1');
  if (v < 0) return -roundHalfUp1(-v);
  const fine = Math.round(v * FINE_SCALE);
  const tenths = Math.floor((fine + FINE_SCALE / 20) / (FINE_SCALE / 10));
  return tenths / 10;
}

/**
 * Chia tổng (tính theo phần mười) cho mẫu số rồi làm tròn nửa lên về số nguyên phần mười,
 * hoàn toàn bằng số học nguyên: kết quả = floor((2·numTenths + den) / (2·den)).
 *
 * Ví dụ: Σ = 595 (phần mười), den = 8 → 595/8 = 74.375 → 74 (tức 7,4).
 */
export function divideToTenths(numTenths: number, den: number): number {
  assertFinite(numTenths, 'divideToTenths');
  if (!Number.isInteger(den) || den <= 0) {
    throw new RangeError(`divideToTenths: mẫu số phải là số nguyên dương (${String(den)})`);
  }
  const n = Math.round(numTenths);
  if (n < 0) return -divideToTenths(-n, den);
  const a = 2 * n + den;
  const b = 2 * den;
  return (a - (a % b)) / b; // chia nguyên chính xác với số nguyên
}

/**
 * Chia tổng theo phần mười cho mẫu và trả về điểm đã làm tròn nửa lên 1 chữ số thập phân.
 * Ví dụ: tx = [7; 8; 6,5], gk = 7, ck = 8 → Σ = 21,5 + 14 + 24 = 59,5 (595 phần mười), den = 8 → 7,4.
 */
export function divideRoundHalfUp1(numTenths: number, den: number): number {
  return divideToTenths(numTenths, den) / 10;
}

/** So sánh điểm theo phần mười: a ≥ b (tránh 6.5 vs 6.49999). */
export function gteTenths(a: number, b: number): boolean {
  return toTenths(a) >= toTenths(b);
}

/** So sánh điểm theo phần mười: a < b. */
export function ltTenths(a: number, b: number): boolean {
  return toTenths(a) < toTenths(b);
}
