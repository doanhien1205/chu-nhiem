/** Nhãn & định dạng số liệu cảm biến */
export const METRIC_LABEL: Record<string, string> = {
  temperature: 'Nhiệt độ',
  humidity: 'Độ ẩm',
  noise: 'Tiếng ồn',
  co2: 'CO₂',
  light: 'Ánh sáng',
  pm25: 'Bụi PM2.5',
};
export const METRIC_UNIT: Record<string, string> = { temperature: '°C', humidity: '%', noise: 'dB', co2: 'ppm', light: 'lux', pm25: 'µg/m³' };

export function formatMetric(key: string, v: number | string | boolean): string {
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'string') return v;
  const unit = METRIC_UNIT[key];
  const n = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(v);
  return unit ? `${n} ${unit}` : n;
}

export const metricLabel = (key: string): string => METRIC_LABEL[key] ?? key;
