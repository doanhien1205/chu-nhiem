/**
 * Tra mã mẫu ZNS (ZBS Template) và dựng template_data từ zns_param_map của mẫu tin.
 * zns_param_map: { "<tên tham số ZNS>": "<khoá context | biểu thức {{...}}>" }; map rỗng → truyền toàn bộ context.
 */
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '../../lib/db';
import { messageTemplates } from '../../db/schema';
import { toMessageTemplate } from '../mappers';
import { renderTemplate } from '../templates';

export interface ZnsTemplateRef {
  templateId: string;
  paramMap: Record<string, string>;
}

/** Mẫu ZNS gắn với khoá mẫu tin (null nếu mẫu không có hoặc chưa cấu hình znsTemplateId) */
export function znsTemplateFor(db: DbOrTx, templateKey: string | null | undefined): ZnsTemplateRef | null {
  if (!templateKey) return null;
  const row = db.select().from(messageTemplates).where(eq(messageTemplates.key, templateKey)).get();
  if (!row) return null;
  const t = toMessageTemplate(row);
  if (!t.znsTemplateId) return null;
  return { templateId: t.znsTemplateId, paramMap: t.znsParamMap };
}

const KEY_RE = /^[a-zA-Z0-9_]+$/;

/** Dựng template_data cho ZNS: mọi giá trị là chuỗi; tham số không có giá trị → '' */
export function buildTemplateData(ref: ZnsTemplateRef, params: Record<string, string>): Record<string, string> {
  const entries = Object.entries(ref.paramMap);
  if (entries.length === 0) return { ...params };
  const out: Record<string, string> = {};
  for (const [znsName, expr] of entries) {
    const e = expr.trim();
    out[znsName] = KEY_RE.test(e) ? (params[e] ?? '') : renderTemplate(e, params);
  }
  return out;
}
