/** Các tab của trang Cài đặt (đồng bộ với tham số `?tab=`) */
export type SettingsTab = 'class' | 'subjects' | 'alerts' | 'zalo' | 'security';
export const SETTINGS_TABS: readonly SettingsTab[] = ['class', 'subjects', 'alerts', 'zalo', 'security'];

export function isSettingsTab(v: string | null): v is SettingsTab {
  return v !== null && (SETTINGS_TABS as readonly string[]).includes(v);
}

/** Chuyển lỗi zod thành map trường → thông báo (lỗi đầu tiên của mỗi trường) */
export function issuesToErrors<K extends string>(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const issue of issues) {
    const k = issue.path[0];
    if (typeof k === 'string' && !(k in out)) out[k as K] = issue.message;
  }
  return out;
}
