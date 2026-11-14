import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Field, controlClass, controlSize } from '../../components/ui/Field';
import { cn } from '../../lib/cn';

export interface ChipInputProps {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  /** Gợi ý (datalist) */
  suggestions?: ReadonlyArray<string>;
  placeholder?: string;
  hint?: string;
  max?: number;
}

/** Nhập danh sách chuỗi tự do dạng chip: Enter/dấu phẩy để thêm, Backspace trên ô rỗng để bỏ chip cuối. */
export function ChipInput({ label, value, onChange, suggestions, placeholder, hint, max = 200 }: ChipInputProps) {
  const [text, setText] = useState('');
  const listId = useId();

  const add = (raw: string) => {
    const parts = raw
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = [...value];
    for (const p of parts) if (!next.includes(p) && next.length < max) next.push(p.slice(0, 100));
    onChange(next);
    setText('');
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && text === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <Field label={label} hint={hint}>
      {(ids) => (
        <div>
          {value.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {value.map((v) => (
                <li key={v} className="inline-flex items-center gap-1 rounded-full bg-surface-muted py-0.5 pl-2.5 pr-1 text-sm ring-1 ring-border ring-inset">
                  {v}
                  <button
                    type="button"
                    className="inline-flex size-5 items-center justify-center rounded-full hover:bg-surface-sunken"
                    aria-label={`Bỏ ${v}`}
                    onClick={() => onChange(value.filter((x) => x !== v))}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            id={ids.id}
            aria-describedby={ids.describedBy}
            list={suggestions && suggestions.length > 0 ? listId : undefined}
            value={text}
            placeholder={placeholder ?? 'Gõ tên rồi nhấn Enter…'}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            onBlur={() => add(text)}
            className={cn(controlClass, controlSize.md)}
            autoComplete="off"
          />
          {suggestions && suggestions.length > 0 && (
            <datalist id={listId}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </div>
      )}
    </Field>
  );
}
