/**
 * Lưới nhập điểm theo môn: STT | Mã | Họ và tên (dính) | TX1..TXn | GK | CK | ĐTBmhk / Kết quả | Thiếu.
 * Phím tắt: Enter/↓ xuống, Shift+Enter/↑ lên, ←/→ (ở đầu/cuối ô) sang ô bên, Tab theo thứ tự tự nhiên,
 * Esc huỷ chữ đang gõ; môn nhận xét: click chuyển vòng — → Đ → CĐ, phím D = Đ, C = CĐ, Delete/Backspace xoá.
 * Dán nhiều ô từ Excel (tab/xuống dòng) được xử lý ở cấp bảng (onPasteGrid).
 */
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { CommentLevel, Subject } from '../../../shared/types';
import { COMMENT_LABEL } from '../../../shared/labels';
import { toTenths } from '../../../domain';
import { ScoreCell } from '../../components/ScoreCell';
import { cn } from '../../lib/cn';
import { formatCellText, missingLabel, parseCellText, sameValue, type CellValue, type ColumnDef, type DerivedRow } from './gridModel';

export type NavDir = 'up' | 'down' | 'left' | 'right';

export interface ScoreGridProps {
  subject: Subject;
  columns: ColumnDef[];
  rows: DerivedRow[];
  /** Khoá toàn bộ ô (đang lưu) */
  disabled?: boolean;
  /** Ngưỡng tô đỏ (mặc định 5,0) */
  lowThreshold?: number;
  onCellChange: (studentId: number, col: ColumnDef, value: CellValue) => void;
  /** Dán nhiều ô từ vị trí (hàng, cột) */
  onPasteGrid: (startRow: number, startCol: number, text: string) => void;
  onInvalid: (message: string) => void;
}

export function ScoreGrid({ subject, columns, rows, disabled, lowThreshold = 5, onCellChange, onPasteGrid, onInvalid }: ScoreGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const isScore = subject.kind === 'score';
  const lowTenths = toTenths(lowThreshold);

  /** Di chuyển focus tới ô kế tiếp theo hướng, bỏ qua ô bị khoá (học sinh miễn). */
  const navigate = useCallback(
    (r: number, c: number, dir: NavDir) => {
      const root = rootRef.current;
      if (!root) return;
      const nRows = rows.length;
      const nCols = columns.length;
      const candidates: Array<[number, number]> = [];
      if (dir === 'down') for (let i = r + 1; i < nRows; i++) candidates.push([i, c]);
      else if (dir === 'up') for (let i = r - 1; i >= 0; i--) candidates.push([i, c]);
      else if (dir === 'right') {
        let rr = r;
        let cc = c + 1;
        while (rr < nRows) {
          if (cc >= nCols) {
            rr += 1;
            cc = 0;
            continue;
          }
          candidates.push([rr, cc]);
          cc += 1;
        }
      } else {
        let rr = r;
        let cc = c - 1;
        while (rr >= 0) {
          if (cc < 0) {
            rr -= 1;
            cc = nCols - 1;
            continue;
          }
          candidates.push([rr, cc]);
          cc -= 1;
        }
      }
      for (const [rr, cc] of candidates) {
        const el = root.querySelector<HTMLElement>(`[data-r="${rr}"][data-c="${cc}"]`);
        if (!el || el.hasAttribute('disabled')) continue;
        el.focus();
        if (el instanceof HTMLInputElement) el.select();
        return;
      }
    },
    [rows.length, columns.length],
  );

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !rootRef.current?.contains(active)) return;
    const r = active.dataset.r;
    const c = active.dataset.c;
    if (r === undefined || c === undefined) return;
    const text = e.clipboardData.getData('text/plain');
    const multi = /[\t\r\n]/.test(text.trim());
    // ô nhập văn bản tự xử lý dán một giá trị; ô Đ/CĐ (button) và dán nhiều ô → xử lý theo lưới
    if (!multi && active instanceof HTMLInputElement) return;
    e.preventDefault();
    onPasteGrid(Number(r), Number(c), text);
  };

  return (
    <div
      ref={rootRef}
      className="relative max-h-[calc(100dvh-14rem)] min-h-48 overflow-auto scrollbar-thin"
      onPaste={onPaste}
      role="region"
      aria-label={`Bảng điểm môn ${subject.name}`}
    >
      <table className="table-sheet">
        <thead>
          <tr>
            <th className="w-10">STT</th>
            <th className="w-20">Mã</th>
            <th className="sticky-col min-w-48">Họ và tên</th>
            {columns.map((col) => (
              <th key={col.key} title={col.title} className="min-w-14">
                {col.label}
                {col.hint && <span className="block text-[10px] font-normal normal-case text-fg-subtle">{col.hint}</span>}
              </th>
            ))}
            <th className="min-w-20" title={isScore ? 'Điểm trung bình môn học kì (TT22 Điều 9)' : 'Kết quả học kì: Đ khi đủ số lần đánh giá và tất cả đều Đ'}>
              {isScore ? 'ĐTBmhk' : 'Kết quả'}
            </th>
            <th className="min-w-14" title="Số cột còn thiếu điểm">
              Thiếu
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((dr) => {
            const { row } = dr;
            return (
              <tr key={row.studentId} className={cn(row.exempt && 'text-fg-subtle')}>
                <td className="text-fg-muted">{dr.index + 1}</td>
                <td className="text-fg-muted">{row.studentCode || '—'}</td>
                <td className="sticky-col font-medium">
                  <span className="flex items-center gap-2">
                    <span className="truncate">{row.studentName}</span>
                    {row.exempt && (
                      <span className="rounded bg-surface-muted px-1.5 text-[11px] font-normal text-fg-muted italic" title="Học sinh được miễn học môn này">
                        Miễn
                      </span>
                    )}
                  </span>
                </td>
                {columns.map((col, c) => {
                  const value = dr.values[c] ?? null;
                  const dirty = dr.dirty[c] ?? false;
                  if (row.exempt) {
                    return (
                      <td key={col.key} className="text-fg-subtle italic">
                        <span className="text-xs">Miễn</span>
                      </td>
                    );
                  }
                  const low = typeof value === 'number' && toTenths(value) < lowTenths;
                  const label = `${row.studentName} – ${col.title}`;
                  return (
                    <td
                      key={col.key}
                      className={cn('cell-input', value === null && 'cell-missing', low && 'cell-low', dirty && 'bg-warning-100 dark:bg-warning-800/40')}
                    >
                      {isScore ? (
                        <ScoreInputCell
                          value={typeof value === 'number' ? value : null}
                          r={dr.index}
                          c={c}
                          dirty={dirty}
                          disabled={disabled}
                          ariaLabel={label}
                          onCommit={(v) => onCellChange(row.studentId, col, v)}
                          onInvalid={onInvalid}
                          onNavigate={(dir) => navigate(dr.index, c, dir)}
                        />
                      ) : (
                        <LevelCycleCell
                          value={value === 'D' || value === 'CD' ? value : null}
                          r={dr.index}
                          c={c}
                          dirty={dirty}
                          disabled={disabled}
                          ariaLabel={label}
                          onCommit={(v) => onCellChange(row.studentId, col, v)}
                          onNavigate={(dir) => navigate(dr.index, c, dir)}
                        />
                      )}
                    </td>
                  );
                })}
                <td className={cn('font-semibold', !row.exempt && !dr.complete && 'text-fg-subtle')}>
                  {row.exempt ? (
                    <ScoreCell value={null} exempt />
                  ) : isScore ? (
                    <ScoreCell value={dr.average} bold lowThreshold={lowThreshold} emptyLabel="–" />
                  ) : (
                    <ScoreCell value={dr.level} bold emptyLabel="–" />
                  )}
                </td>
                <td>
                  {row.exempt ? (
                    ''
                  ) : dr.missing.length > 0 ? (
                    <span className="text-warning-700 dark:text-warning-100" title={`Còn thiếu: ${dr.missing.map(missingLabel).join(', ')}`}>
                      {dr.missing.length}
                    </span>
                  ) : (
                    <span className="text-success-600" aria-label="Đủ điểm">
                      ✓
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------
// Ô nhập điểm số
// ---------------------------------------------------------------------

interface ScoreInputCellProps {
  value: number | null;
  r: number;
  c: number;
  dirty: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (value: number | null) => void;
  onInvalid: (message: string) => void;
  onNavigate: (dir: NavDir) => void;
}

function ScoreInputCell({ value, r, c, dirty, disabled, ariaLabel, onCommit, onInvalid, onNavigate }: ScoreInputCellProps) {
  const [text, setText] = useState(() => formatCellText(value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);

  // Giá trị ngoài đổi (hoàn tác, dán, tải lại) → đồng bộ chữ khi không đang gõ
  useEffect(() => {
    if (!focused.current) {
      setText(formatCellText(value));
      setInvalid(false);
    }
  }, [value]);

  /** Chuẩn hoá + ghi nhận giá trị; trả false nếu không hợp lệ (không rời ô). */
  const commit = (): boolean => {
    const res = parseCellText('score', text);
    if (!res.ok) {
      setInvalid(true);
      onInvalid(res.message);
      return false;
    }
    const v = typeof res.value === 'number' ? res.value : null;
    setInvalid(false);
    setText(formatCellText(v));
    if (!sameValue(v, value)) onCommit(v);
    return true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        if (commit()) onNavigate(e.shiftKey ? 'up' : 'down');
        break;
      case 'ArrowDown':
        e.preventDefault();
        if (commit()) onNavigate('down');
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (commit()) onNavigate('up');
        break;
      case 'ArrowLeft':
        if (el.selectionStart === 0 && el.selectionEnd === 0) {
          e.preventDefault();
          if (commit()) onNavigate('left');
        }
        break;
      case 'ArrowRight':
        if (el.selectionStart === text.length && el.selectionEnd === text.length) {
          e.preventDefault();
          if (commit()) onNavigate('right');
        }
        break;
      case 'Escape':
        e.preventDefault();
        setText(formatCellText(value));
        setInvalid(false);
        break;
      default:
        break;
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      data-r={r}
      data-c={c}
      value={text}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      title={dirty ? 'Chưa lưu' : undefined}
      onChange={(e) => {
        setText(e.target.value);
        if (invalid) setInvalid(false);
      }}
      onFocus={(e) => {
        focused.current = true;
        e.target.select();
      }}
      onBlur={() => {
        focused.current = false;
        if (!commit()) {
          // rời ô với giá trị sai → trả về giá trị cũ
          setText(formatCellText(value));
          setInvalid(false);
        }
      }}
      onKeyDown={onKeyDown}
      className={cn(invalid && 'bg-danger-50 ring-2 ring-inset ring-danger-500 dark:bg-danger-800/30')}
    />
  );
}

// ---------------------------------------------------------------------
// Ô Đ/CĐ (môn nhận xét)
// ---------------------------------------------------------------------

interface LevelCycleCellProps {
  value: CommentLevel | null;
  r: number;
  c: number;
  dirty: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (value: CommentLevel | null) => void;
  onNavigate: (dir: NavDir) => void;
}

function nextLevel(v: CommentLevel | null): CommentLevel | null {
  if (v === null) return 'D';
  if (v === 'D') return 'CD';
  return null;
}

function LevelCycleCell({ value, r, c, dirty, disabled, ariaLabel, onCommit, onNavigate }: LevelCycleCellProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = e.key;
    if (k === 'Enter') {
      e.preventDefault();
      onNavigate(e.shiftKey ? 'up' : 'down');
    } else if (k === ' ') {
      e.preventDefault();
      onCommit(nextLevel(value));
    } else if (k === 'ArrowDown') {
      e.preventDefault();
      onNavigate('down');
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      onNavigate('up');
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      onNavigate('left');
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      onNavigate('right');
    } else if (k === 'd' || k === 'D' || k === 'đ' || k === 'Đ' || k === '1') {
      e.preventDefault();
      if (value !== 'D') onCommit('D');
    } else if (k === 'c' || k === 'C' || k === '0') {
      e.preventDefault();
      if (value !== 'CD') onCommit('CD');
    } else if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      if (value !== null) onCommit(null);
    }
  };

  let content: ReactNode;
  if (value === null) content = <span className="text-fg-subtle">—</span>;
  else content = <span className={cn('font-semibold', value === 'D' ? 'text-success-700 dark:text-success-200' : 'text-danger-600')}>{COMMENT_LABEL[value]}</span>;

  return (
    <button
      type="button"
      data-r={r}
      data-c={c}
      disabled={disabled}
      aria-label={`${ariaLabel}: ${value ? (value === 'D' ? 'Đạt' : 'Chưa đạt') : 'chưa đánh giá'}`}
      title={(dirty ? 'Chưa lưu · ' : '') + 'Bấm để đổi (— → Đ → CĐ); phím D = Đ, C = CĐ, Delete = xoá'}
      onClick={() => onCommit(nextLevel(value))}
      onKeyDown={onKeyDown}
      className="h-8 w-14 bg-transparent text-center outline-none focus:bg-brand-50 focus:ring-2 focus:ring-inset focus:ring-brand-500 disabled:cursor-not-allowed dark:focus:bg-brand-950"
    >
      {content}
    </button>
  );
}
