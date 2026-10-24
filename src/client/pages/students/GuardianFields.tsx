import type { Guardian, GuardianRelation } from '../../../shared/types';
import { GUARDIAN_RELATION_LABEL } from '../../../shared/labels';
import type { GuardianBody } from '../../api/endpoints';
import { Checkbox } from '../../components/ui/Checkbox';
import { Input } from '../../components/ui/Input';
import { Select, type SelectOption } from '../../components/ui/Select';

/** Dữ liệu một dòng phụ huynh trong form (chưa validate). */
export interface GuardianDraft {
  /** khoá React cho dòng (không gửi lên máy chủ) */
  key: number;
  /** id phụ huynh đã có (chỉ để hiển thị; PUT học sinh thay toàn bộ phụ huynh) */
  id: number | null;
  name: string;
  relation: GuardianRelation;
  phone: string;
  /** SĐT Zalo trùng SĐT liên lạc (mặc định) */
  sameZalo: boolean;
  zaloPhone: string;
  zaloUserId: string | null;
  isPrimary: boolean;
  notify: boolean;
  note: string;
}

let draftSeq = 0;

export function emptyGuardian(partial?: Partial<GuardianDraft>): GuardianDraft {
  return {
    key: ++draftSeq,
    id: null,
    name: '',
    relation: 'me',
    phone: '',
    sameZalo: true,
    zaloPhone: '',
    zaloUserId: null,
    isPrimary: false,
    notify: true,
    note: '',
    ...partial,
  };
}

export function guardianToDraft(g: Guardian): GuardianDraft {
  const same = !g.zaloPhone || g.zaloPhone === g.phone;
  return emptyGuardian({
    id: g.id,
    name: g.name,
    relation: g.relation,
    phone: g.phone,
    sameZalo: same,
    zaloPhone: same ? '' : g.zaloPhone,
    zaloUserId: g.zaloUserId,
    isPrimary: g.isPrimary,
    notify: g.notify,
    note: g.note,
  });
}

/** Chuyển dòng form → body gửi API (SĐT Zalo = SĐT khi chọn "cùng số"). */
export function draftToGuardianBody(d: GuardianDraft): GuardianBody {
  return {
    name: d.name,
    relation: d.relation,
    phone: d.phone,
    zaloPhone: d.sameZalo ? d.phone : d.zaloPhone,
    zaloUserId: d.zaloUserId,
    isPrimary: d.isPrimary,
    notify: d.notify,
    note: d.note,
  };
}

export const RELATION_OPTIONS: ReadonlyArray<SelectOption<GuardianRelation>> = (
  Object.keys(GUARDIAN_RELATION_LABEL) as GuardianRelation[]
).map((r) => ({ value: r, label: GUARDIAN_RELATION_LABEL[r] }));

export interface GuardianFieldsProps {
  value: GuardianDraft;
  onChange: (next: GuardianDraft) => void;
  /** Lỗi theo trường (khoá: name, phone, zaloPhone…) */
  errors?: Record<string, string | undefined>;
  /** Ẩn các cờ "chính / nhận thông báo" (khi form bên ngoài tự xử lý) */
  hideFlags?: boolean;
  disabled?: boolean;
}

/** Các ô nhập của một phụ huynh: tên, quan hệ, SĐT, SĐT Zalo, chính, nhận thông báo. */
export function GuardianFields({ value, onChange, errors = {}, hideFlags, disabled }: GuardianFieldsProps) {
  const set = <K extends keyof GuardianDraft>(k: K, v: GuardianDraft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Input
        label="Họ tên phụ huynh"
        required
        value={value.name}
        onChange={(e) => set('name', e.target.value)}
        error={errors.name}
        maxLength={100}
        disabled={disabled}
        autoComplete="off"
      />
      <Select
        label="Quan hệ"
        options={RELATION_OPTIONS}
        value={value.relation}
        onValueChange={(v) => v !== '' && set('relation', v)}
        error={errors.relation}
        disabled={disabled}
      />
      <Input
        label="Số điện thoại"
        type="tel"
        inputMode="tel"
        placeholder="0912 345 678"
        value={value.phone}
        onChange={(e) => set('phone', e.target.value)}
        error={errors.phone}
        hint={!errors.phone ? '10 số, bắt đầu bằng 0 (hoặc +84)' : undefined}
        disabled={disabled}
        autoComplete="off"
      />
      <div className="flex flex-col gap-1">
        {value.sameZalo ? (
          <Input label="Số Zalo" value={value.phone} readOnly disabled className="bg-surface-muted" hint="Dùng cùng số điện thoại" />
        ) : (
          <Input
            label="Số Zalo"
            type="tel"
            inputMode="tel"
            placeholder="0912 345 678"
            value={value.zaloPhone}
            onChange={(e) => set('zaloPhone', e.target.value)}
            error={errors.zaloPhone}
            disabled={disabled}
            autoComplete="off"
          />
        )}
        <Checkbox
          label="Zalo cùng số điện thoại"
          checked={value.sameZalo}
          onCheckedChange={(c) => onChange({ ...value, sameZalo: c, zaloPhone: c ? '' : value.zaloPhone })}
          disabled={disabled}
          containerClassName="text-xs"
        />
      </div>
      {!hideFlags && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-2">
          <Checkbox
            label="Phụ huynh chính"
            description="Người nhận liên lạc mặc định"
            checked={value.isPrimary}
            onCheckedChange={(c) => set('isPrimary', c)}
            disabled={disabled}
          />
          <Checkbox
            label="Nhận thông báo Zalo"
            checked={value.notify}
            onCheckedChange={(c) => set('notify', c)}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}
