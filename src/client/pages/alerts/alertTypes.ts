import type { Alert } from '../../../shared/types';

/** Nhãn tiếng Việt cho mã loại cảnh báo (docs/DESIGN.md mục 2.8). */
export const ALERT_TYPE_LABEL: Record<string, string> = {
  low_score: 'Điểm thành phần thấp',
  low_avg_hk: 'ĐTB môn học kì thấp',
  low_avg_cn: 'ĐTB môn cả năm thấp',
  comment_cd: 'Môn nhận xét Chưa đạt',
  academic_risk: 'Nguy cơ học tập Chưa đạt',
  absence: 'Nghỉ học nhiều',
  unexcused_absence: 'Nghỉ không phép',
  violations_repeat: 'Vi phạm lặp lại',
  violation_severe: 'Vi phạm mức độ 3',
  conduct_risk: 'Điểm thi đua giảm mạnh',
};

export function alertTypeLabel(type: string): string {
  return ALERT_TYPE_LABEL[type] ?? type;
}

/** Liên kết sang trang Tin nhắn với mẫu tin gợi ý và tham số của cảnh báo (JSON URL-encoded). */
export function zaloLinkForAlert(alert: Alert): string | null {
  if (!alert.templateKey) return null;
  const sp = new URLSearchParams({ studentId: String(alert.studentId), template: alert.templateKey });
  if (alert.params && Object.keys(alert.params).length > 0) sp.set('params', JSON.stringify(alert.params));
  sp.set('alertKey', alert.key);
  return `/tin-nhan?${sp.toString()}`;
}
