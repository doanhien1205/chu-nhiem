import { useEffect, useState } from 'react';
import type { Level4 } from '../../../shared/types';

/**
 * Màu biểu đồ cho trang Tổng hợp.
 *
 * Nguyên tắc (skill dataviz):
 * - Màu mức Tốt/Khá/Đạt/Chưa đạt là màu TRẠNG THÁI (good → critical) – trùng tone với LevelBadge
 *   (success / brand / warning / danger) để người dùng chỉ cần học một lần; luôn đi kèm nhãn + chú giải.
 * - Một chuỗi (ĐTB môn) dùng duy nhất màu brand; dải ordinal (histogram) là một màu brand nhạt → đậm.
 * - Chữ trên biểu đồ dùng token chữ (fg / fg-muted), không dùng màu chuỗi.
 *
 * Giá trị đọc từ biến CSS của styles.css (getComputedStyle); nếu không có thì dùng hằng đúng bằng token.
 * Các bộ màu dưới đây đã chạy `scripts/validate_palette.js`:
 *   sáng  #16a34a #3363f5 #d97706 #b91c1c → PASS mọi kiểm tra trên nền #ffffff
 *   tối   #16a34a #598aff #d97706 #b91c1c → PASS (WARN tương phản #b91c1c 2,79:1 → bù bằng nhãn trực tiếp + bảng số liệu)
 *   ordinal sáng brand 300→900, tối brand 600→200 → PASS (--ordinal)
 */
export type LevelKey = Level4 | 'none';

export interface ChartTheme {
  dark: boolean;
  surface: string;
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  border: string;
  /** màu một chuỗi (brand) */
  series: string;
  /** màu trạng thái theo mức + "chưa đủ dữ liệu" (xám de-emphasis) */
  level: Record<LevelKey, string>;
  /** màu chữ đặt bên trong ô màu mức */
  levelInk: Record<LevelKey, string>;
  /** dải ordinal 5 bậc theo độ lớn tăng dần (bậc cuối nổi bật nhất) */
  ordinal: [string, string, string, string, string];
  /** chỉ báo nguy cơ (điểm dưới 5) */
  danger: string;
}

const TOKEN = {
  brand200: '#bcd2ff',
  brand300: '#8eb4ff',
  brand400: '#598aff',
  brand500: '#3363f5',
  brand600: '#1f4fd6',
  brand900: '#1c326d',
  success600: '#16a34a',
  warning600: '#d97706',
  danger600: '#dc2626',
  danger700: '#b91c1c',
} as const;

function readVar(name: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch {
    return fallback;
  }
}

export function buildChartTheme(dark: boolean): ChartTheme {
  const surface = readVar('--surface', dark ? '#0f1626' : '#ffffff');
  const fg = readVar('--fg', dark ? '#e6eaf2' : '#0f172a');
  const fgMuted = readVar('--fg-muted', dark ? '#a3adc2' : '#5b6577');
  const fgSubtle = readVar('--fg-subtle', dark ? '#74809a' : '#8a93a5');
  const border = readVar('--border', dark ? '#273248' : '#dfe4ec');

  const brand = dark ? readVar('--color-brand-400', TOKEN.brand400) : readVar('--color-brand-500', TOKEN.brand500);
  const success = readVar('--color-success-600', TOKEN.success600);
  const warning = readVar('--color-warning-600', TOKEN.warning600);
  const danger = readVar('--color-danger-700', TOKEN.danger700);

  const ordinal: ChartTheme['ordinal'] = dark
    ? [
        readVar('--color-brand-600', TOKEN.brand600),
        readVar('--color-brand-500', TOKEN.brand500),
        readVar('--color-brand-400', TOKEN.brand400),
        readVar('--color-brand-300', TOKEN.brand300),
        readVar('--color-brand-200', TOKEN.brand200),
      ]
    : [
        readVar('--color-brand-300', TOKEN.brand300),
        readVar('--color-brand-400', TOKEN.brand400),
        readVar('--color-brand-500', TOKEN.brand500),
        readVar('--color-brand-600', TOKEN.brand600),
        readVar('--color-brand-900', TOKEN.brand900),
      ];

  return {
    dark,
    surface,
    fg,
    fgMuted,
    fgSubtle,
    border,
    series: brand,
    level: { T: success, K: brand, D: warning, CD: danger, none: fgSubtle },
    // chữ trong ô: trắng, riêng ô vàng cam dùng gần đen (theo độ sáng của nền ô)
    levelInk: { T: '#ffffff', K: '#ffffff', D: '#0b0b0b', CD: '#ffffff', none: '#ffffff' },
    ordinal,
    danger: readVar('--color-danger-600', TOKEN.danger600),
  };
}

function prefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Theme biểu đồ theo chế độ sáng/tối hiện tại; khi in luôn dùng bộ màu sáng. */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(() => buildChartTheme(prefersDark()));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setTheme(buildChartTheme(mq.matches));
    const onBeforePrint = () => setTheme(buildChartTheme(false));
    mq.addEventListener('change', sync);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', sync);
    // đọc lại sau khi CSS đã áp dụng (lần render đầu có thể chạy trước stylesheet)
    const t = window.setTimeout(sync, 0);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', sync);
      window.clearTimeout(t);
    };
  }, []);

  return theme;
}
