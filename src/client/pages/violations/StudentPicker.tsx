import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { Student } from '../../../shared/types';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { controlClass, controlSize } from '../../components/ui/Field';
import { cn } from '../../lib/cn';
import { matchesSearch } from '../../lib/format';

export interface StudentPickerProps {
  students: ReadonlyArray<Student>;
  value: number[];
  onChange: (ids: number[]) => void;
  label?: string;
  error?: string;
  hint?: string;
  loading?: boolean;
  /** Chỉ cho chọn một học sinh */
  single?: boolean;
}

const MAX_RESULTS = 60;

/**
 * Chọn một/nhiều học sinh: ô tìm kiếm không dấu + danh sách gợi ý + chip học sinh đã chọn.
 * Enter chọn kết quả đầu tiên, Backspace trên ô rỗng bỏ chip cuối, Esc đóng danh sách.
 */
export function StudentPicker({ students, value, onChange, label = 'Học sinh', error, hint, loading, single }: StudentPickerProps) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const selected = value.map((id) => byId.get(id)).filter((s): s is Student => !!s);
  const results = useMemo(() => {
    const picked = new Set(value);
    return students.filter((s) => !picked.has(s.id) && (matchesSearch(s.fullName, q) || matchesSearch(s.code, q))).slice(0, MAX_RESULTS);
  }, [students, value, q]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const add = (id: number) => {
    onChange(single ? [id] : [...value, id]);
    setQ('');
    if (single) setOpen(false);
    else inputRef.current?.focus();
  };
  const remove = (id: number) => onChange(value.filter((v) => v !== id));

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = results[0];
      if (first) add(first.id);
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Backspace' && q === '' && value.length > 0) {
      const last = value[value.length - 1];
      if (last !== undefined) remove(last);
    }
  };

  return (
    <Field label={label} error={error} hint={hint} required>
      {(ids) => (
        <div ref={wrapRef} className="relative">
          {selected.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Học sinh đã chọn">
              {selected.map((s) => (
                <li
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-sm text-brand-800 ring-1 ring-brand-200 ring-inset dark:bg-brand-950 dark:text-brand-100 dark:ring-brand-800"
                >
                  {s.fullName}
                  <button
                    type="button"
                    onClick={() => remove(s.id)}
                    className="inline-flex size-5 items-center justify-center rounded-full hover:bg-brand-200/70 dark:hover:bg-brand-800"
                    aria-label={`Bỏ chọn ${s.fullName}`}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 size-4 text-fg-subtle" aria-hidden="true" />
            <input
              ref={inputRef}
              id={ids.id}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={`${ids.id}-list`}
              aria-autocomplete="list"
              aria-invalid={ids.invalid || undefined}
              aria-describedby={ids.describedBy}
              autoComplete="off"
              placeholder={loading ? 'Đang tải danh sách…' : single ? 'Gõ tên học sinh…' : 'Gõ tên để thêm học sinh (không cần dấu)…'}
              value={q}
              disabled={loading}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={onKey}
              className={cn(controlClass, controlSize.md, 'pl-9')}
            />
          </div>
          {open && !loading && (
            <ul
              id={`${ids.id}-list`}
              role="listbox"
              aria-label="Kết quả tìm kiếm học sinh"
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-56 overflow-auto rounded-md border border-border bg-surface-elevated py-1 shadow-lg scrollbar-thin"
            >
              {results.length === 0 ? (
                <li className="px-3 py-2 text-sm text-fg-muted">{students.length === 0 ? 'Lớp chưa có học sinh.' : 'Không có kết quả phù hợp.'}</li>
              ) : (
                results.map((s, i) => (
                  <li key={s.id} role="option" aria-selected={false}>
                    <button
                      type="button"
                      onClick={() => add(s.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-brand-50 dark:hover:bg-brand-950',
                        i === 0 && q !== '' && 'bg-surface-muted',
                      )}
                    >
                      <span className="truncate">{s.fullName}</span>
                      {s.code && <span className="shrink-0 font-mono text-xs text-fg-subtle">{s.code}</span>}
                    </button>
                  </li>
                ))
              )}
              {!single && results.length > 1 && q !== '' && (
                <li className="border-t border-border px-2 pt-1">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      onChange([...value, ...results.map((s) => s.id)]);
                      setQ('');
                    }}
                  >
                    Thêm tất cả {results.length} kết quả
                  </Button>
                </li>
              )}
            </ul>
          )}
          {!single && students.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
              <span>Đã chọn {value.length}/{students.length}</span>
              {value.length < students.length && (
                <button type="button" className="text-brand-600 hover:underline" onClick={() => onChange(students.map((s) => s.id))}>
                  Chọn cả lớp
                </button>
              )}
              {value.length > 0 && (
                <button type="button" className="text-brand-600 hover:underline" onClick={() => onChange([])}>
                  Bỏ chọn tất cả
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
