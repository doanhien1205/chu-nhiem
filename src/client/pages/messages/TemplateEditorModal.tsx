import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { MessageTemplate } from '../../../shared/types';
import { TEMPLATE_PLACEHOLDERS } from '../../../shared/constants';
import { messageTemplateInputSchema, type MessageTemplateInput } from '../../../shared/schemas';
import { Button } from '../../components/ui/Button';
import { Callout } from '../../components/ui/Callout';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { SAMPLE_PARAMS, extractPlaceholders, issuesToErrors, renderTemplate } from './shared';

export interface TemplateEditorModalProps {
  open: boolean;
  /** null = thêm mẫu mới */
  template: MessageTemplate | null;
  /** Các khoá đã có (kiểm tra trùng khi thêm mới) */
  existingKeys: ReadonlySet<string>;
  /** Hiển thị phần cấu hình ZNS */
  showZns: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (input: MessageTemplateInput) => void | Promise<void>;
}

interface ZnsRow {
  param: string;
  value: string;
}

interface FormState {
  key: string;
  name: string;
  body: string;
  znsTemplateId: string;
  znsRows: ZnsRow[];
}

type FormErrors = Partial<Record<'key' | 'name' | 'body' | 'znsTemplateId' | 'znsParamMap', string>>;

function toForm(t: MessageTemplate | null): FormState {
  return {
    key: t?.key ?? '',
    name: t?.name ?? '',
    body: t?.body ?? '',
    znsTemplateId: t?.znsTemplateId ?? '',
    znsRows: Object.entries(t?.znsParamMap ?? {}).map(([param, value]) => ({ param, value })),
  };
}

const PLACEHOLDER_OPTIONS = TEMPLATE_PLACEHOLDERS.map((p) => ({ value: `{{${p.key}}}`, label: `${p.label} – {{${p.key}}}` }));

export function TemplateEditorModal(props: TemplateEditorModalProps) {
  // Khoá theo template để reset state khi mở mẫu khác
  return props.open ? <TemplateEditorInner key={props.template?.id ?? 'new'} {...props} /> : null;
}

function TemplateEditorInner({ template, existingKeys, showZns, saving, onClose, onSave }: TemplateEditorModalProps) {
  const isNew = template === null;
  const [form, setForm] = useState<FormState>(() => toForm(template));
  const [errors, setErrors] = useState<FormErrors>({});
  // Textarea của UI kit không nhận ref → tra textarea qua phần tử bọc
  const bodyWrapRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => (k in e ? { ...e, [k]: undefined } : e));
  };

  const insertPlaceholder = (key: string) => {
    const token = `{{${key}}}`;
    const el = bodyWrapRef.current?.querySelector('textarea') ?? null;
    if (!el) {
      set('body', form.body + token);
      return;
    }
    const start = el.selectionStart ?? form.body.length;
    const end = el.selectionEnd ?? start;
    const next = form.body.slice(0, start) + token + form.body.slice(end);
    set('body', next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const previewText = useMemo(() => renderTemplate(form.body, SAMPLE_PARAMS), [form.body]);
  const unknownPlaceholders = useMemo(() => extractPlaceholders(form.body).filter((k) => !(k in SAMPLE_PARAMS)), [form.body]);

  const submit = () => {
    const znsParamMap: Record<string, string> = {};
    for (const row of form.znsRows) {
      const p = row.param.trim();
      if (p) znsParamMap[p] = row.value;
    }
    const parsed = messageTemplateInputSchema.safeParse({
      key: form.key.trim().toLowerCase(),
      name: form.name,
      body: form.body,
      znsTemplateId: form.znsTemplateId,
      znsParamMap,
    });
    if (!parsed.success) {
      setErrors(issuesToErrors<keyof FormErrors>(parsed.error.issues));
      return;
    }
    if (isNew && existingKeys.has(parsed.data.key)) {
      setErrors({ key: 'Khoá này đã tồn tại – chọn khoá khác' });
      return;
    }
    void onSave(parsed.data);
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      size="xl"
      title={isNew ? 'Thêm mẫu tin nhắn' : `Sửa mẫu “${template.name}”`}
      description="Placeholder dạng {{ten}} sẽ được thay bằng dữ liệu thật khi gửi."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={saving}>
            {isNew ? 'Thêm mẫu' : 'Lưu mẫu'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Input
              label="Khoá (key)"
              required
              value={form.key}
              onChange={(e) => set('key', e.target.value.toLowerCase())}
              disabled={!isNew}
              error={errors.key}
              hint={isNew ? 'Chữ thường, số, gạch dưới (vd nhac_nho_hoc_phi)' : template.isSystem ? 'Mẫu hệ thống – không đổi khoá' : 'Không đổi khoá sau khi tạo'}
              placeholder="thong_bao_rieng"
              className="font-mono"
              maxLength={50}
              autoFocus={isNew}
            />
            <Input label="Tên mẫu" required value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} maxLength={100} autoFocus={!isNew} />
          </div>

          <div ref={bodyWrapRef}>
            <Textarea
              label="Nội dung"
              required
              rows={10}
              value={form.body}
              onChange={(e) => set('body', e.target.value)}
              error={errors.body}
              maxLength={4000}
              showCount
              className="font-mono text-[13px]"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">Chèn placeholder</p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_PLACEHOLDERS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => insertPlaceholder(p.key)}
                  title={p.label}
                  className="inline-flex items-center rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-fg-muted transition-colors hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-950"
                >
                  {`{{${p.key}}}`}
                </button>
              ))}
            </div>
          </div>

          {showZns && (
            <fieldset className="rounded-md border border-border p-3">
              <legend className="px-1 text-sm font-medium">Zalo ZNS (tin theo mẫu đã duyệt)</legend>
              <Input
                label="Mã mẫu ZNS (template_id)"
                value={form.znsTemplateId}
                onChange={(e) => set('znsTemplateId', e.target.value)}
                error={errors.znsTemplateId}
                hint="Lấy từ danh sách mẫu ZNS trong Cài đặt › Zalo. Để trống nếu mẫu này không gửi qua ZNS."
                className="font-mono"
                size="sm"
                maxLength={50}
              />
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-sm font-medium">Ánh xạ tham số ZNS → dữ liệu ứng dụng</p>
                  <Button size="xs" variant="ghost" leftIcon={<Plus />} onClick={() => set('znsRows', [...form.znsRows, { param: '', value: '' }])}>
                    Thêm dòng
                  </Button>
                </div>
                {form.znsRows.length === 0 ? (
                  <p className="text-xs text-fg-muted">Chưa có ánh xạ. Mỗi tham số trong mẫu ZNS cần trỏ tới một placeholder của ứng dụng.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {form.znsRows.map((row, i) => (
                      <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                        <Input
                          size="sm"
                          value={row.param}
                          placeholder="tên tham số ZNS"
                          aria-label="Tên tham số ZNS"
                          className="font-mono"
                          onChange={(e) => set('znsRows', form.znsRows.map((r, j) => (j === i ? { ...r, param: e.target.value } : r)))}
                        />
                        <Select
                          size="sm"
                          options={PLACEHOLDER_OPTIONS}
                          value={row.value}
                          placeholder="— chọn placeholder —"
                          aria-label="Placeholder ứng dụng"
                          onValueChange={(v) => set('znsRows', form.znsRows.map((r, j) => (j === i ? { ...r, value: v } : r)))}
                        />
                        <Button size="icon-sm" variant="ghost" aria-label="Xoá dòng" onClick={() => set('znsRows', form.znsRows.filter((_, j) => j !== i))}>
                          <Trash2 />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                {errors.znsParamMap && <p className="mt-1 text-xs text-danger-600">{errors.znsParamMap}</p>}
              </div>
            </fieldset>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">Xem trước với dữ liệu mẫu</p>
            <div className="min-h-40 rounded-md border border-border bg-surface-muted p-3 text-sm leading-relaxed whitespace-pre-wrap">
              {previewText || <span className="text-fg-subtle">Nhập nội dung để xem trước…</span>}
            </div>
          </div>
          {unknownPlaceholders.length > 0 && (
            <Callout tone="warning" compact title="Placeholder không nhận dạng được">
              {unknownPlaceholders.map((k) => `{{${k}}}`).join(', ')} – máy chủ sẽ giữ nguyên hoặc cần nhập tay khi gửi.
            </Callout>
          )}
          <Callout tone="neutral" compact>
            Dữ liệu mẫu: học sinh <em>{SAMPLE_PARAMS.ten_hs}</em>, phụ huynh <em>{SAMPLE_PARAMS.ten_ph}</em>, lớp {SAMPLE_PARAMS.lop}. Khi gửi thật, các placeholder về học sinh/lớp/GVCN được điền tự
            động; các placeholder khác (nội dung, môn, điểm…) nhập ở màn Soạn tin hoặc được điền sẵn từ Cảnh báo.
          </Callout>
        </div>
      </div>
    </Modal>
  );
}
