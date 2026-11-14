import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { FundSummary, FundTransactionType } from '../../../shared/types';
import { FUND_TX_TYPE_LABEL, formatVND } from '../../../shared/labels';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { useChartTheme, type ChartTheme } from '../summary/chartTheme';
import { categoryLabel, formatMoneyCompact } from './common';

/**
 * Biểu đồ quỹ lớp (skill dataviz).
 * - Hai chuỗi Thu / Chi là danh tính (categorical): Thu = brand (theme.series), Chi = cam (theme.level.D – #d97706).
 *   Đã chạy validate_palette.js: sáng #3363f5,#d97706 trên #ffffff → PASS (CVD ΔE 33,2; thường 38,7);
 *   tối #598aff,#d97706 trên #0f1626 → PASS (CVD ΔE 30,0; thường 33,0). Màu theo thực thể – không đổi khi lọc.
 * - Cột ≤ 24px, đầu bo 4px, gốc vuông; khe 2px giữa hai cột cạnh nhau; lưới hairline; một trục.
 * - Luôn có chú giải (2 chuỗi), tooltip theo cột và chế độ "Bảng số liệu" tương đương.
 */

const TX_TYPES: FundTransactionType[] = ['thu', 'chi'];

function seriesColor(theme: ChartTheme, t: FundTransactionType): string {
  return t === 'thu' ? theme.series : theme.level.D;
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function ChartFrame({
  title,
  description,
  legend,
  table,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  legend?: ReactNode;
  table: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <Card className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader
        title={title}
        description={description}
        actions={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setShowTable((v) => !v)}
            leftIcon={showTable ? <ChartColumn /> : <Table2 />}
            aria-pressed={showTable}
            aria-controls={id}
          >
            {showTable ? 'Biểu đồ' : 'Bảng số liệu'}
          </Button>
        }
      />
      {!showTable && legend && <div className="mb-2">{legend}</div>}
      <div id={id} className="min-w-0 flex-1">
        {showTable ? <div className="overflow-x-auto scrollbar-thin">{table}</div> : children}
      </div>
    </Card>
  );
}

function TxLegend({ theme }: { theme: ChartTheme }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted" aria-label="Chú giải">
      {TX_TYPES.map((t) => (
        <li key={t} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: seriesColor(theme, t) }} aria-hidden="true" />
          {FUND_TX_TYPE_LABEL[t]}
        </li>
      ))}
    </ul>
  );
}

function TipBox({ title, rows }: { title: ReactNode; rows: Array<{ key: string; label: string; value: ReactNode; color?: string }> }) {
  return (
    <div className="rounded-md border border-border bg-surface-elevated px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-fg">{title}</p>
      <ul className="flex flex-col gap-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            {r.color && <span className="inline-block h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden="true" />}
            <span className="font-semibold tabular-nums text-fg">{r.value}</span>
            <span className="text-fg-muted">{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function rowOf<T>(payload: TooltipContentProps['payload'] | undefined): T | undefined {
  const first = payload?.[0];
  if (!first || first.payload === undefined || first.payload === null) return undefined;
  return first.payload as T;
}

// ---------------------------------------------------------------------
// 1. Thu/chi theo tháng – cột nhóm
// ---------------------------------------------------------------------

interface MonthRow {
  month: string;
  label: string;
  longLabel: string;
  thu: number;
  chi: number;
}

function monthLabels(month: string): { label: string; longLabel: string } {
  const [y, m] = month.split('-');
  return { label: `T${Number(m)}/${(y ?? '').slice(2)}`, longLabel: `Tháng ${Number(m)}/${y ?? ''}` };
}

function MonthTooltip(props: TooltipContentProps & { theme: ChartTheme }) {
  const row = rowOf<MonthRow>(props.payload);
  if (!props.active || !row) return null;
  return (
    <TipBox
      title={row.longLabel}
      rows={[
        { key: 'thu', label: 'Thu', value: formatVND(row.thu), color: seriesColor(props.theme, 'thu') },
        { key: 'chi', label: 'Chi', value: formatVND(row.chi), color: seriesColor(props.theme, 'chi') },
        { key: 'net', label: 'Chênh lệch', value: formatVND(row.thu - row.chi) },
      ]}
    />
  );
}

export function MonthlyChart({ byMonth }: { byMonth: FundSummary['byMonth'] }) {
  const theme = useChartTheme();
  const data = useMemo<MonthRow[]>(() => byMonth.map((m) => ({ ...m, ...monthLabels(m.month) })), [byMonth]);
  const empty = data.every((d) => d.thu === 0 && d.chi === 0);

  const table = (
    <table className="w-full text-sm">
      <thead className="text-xs text-fg-muted uppercase">
        <tr>
          <th className="py-1 pr-3 text-left font-semibold">Tháng</th>
          <th className="py-1 pr-3 text-right font-semibold">Thu</th>
          <th className="py-1 pr-3 text-right font-semibold">Chi</th>
          <th className="py-1 text-right font-semibold">Chênh lệch</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {data.map((d) => (
          <tr key={d.month}>
            <td className="py-1 pr-3">{d.longLabel}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{formatVND(d.thu)}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{formatVND(d.chi)}</td>
            <td className={cn('py-1 text-right tabular-nums', d.thu - d.chi < 0 && 'text-danger-600')}>{formatVND(d.thu - d.chi)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <ChartFrame title="Thu – chi theo tháng" description="Từ đầu học kì I đến nay." legend={<TxLegend theme={theme} />} table={table}>
      {empty ? (
        <p className="py-10 text-center text-sm text-fg-muted">Chưa có giao dịch thu/chi nào.</p>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={theme.border} strokeOpacity={0.8} />
            <XAxis dataKey="label" interval={0} tick={{ fill: theme.fgMuted, fontSize: 11 }} axisLine={{ stroke: theme.border }} tickLine={false} />
            <YAxis
              width={56}
              tick={{ fill: theme.fgMuted, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => formatMoneyCompact(v)}
              allowDecimals={false}
            />
            <Tooltip cursor={{ fill: theme.border, fillOpacity: 0.3 }} content={(p) => <MonthTooltip {...p} theme={theme} />} isAnimationActive={false} />
            {TX_TYPES.map((t) => (
              <Bar key={t} dataKey={t} name={FUND_TX_TYPE_LABEL[t]} fill={seriesColor(theme, t)} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
}

// ---------------------------------------------------------------------
// 2. Theo danh mục – cột ngang, thu/chi tách màu
// ---------------------------------------------------------------------

interface CatRow {
  key: string;
  label: string;
  type: FundTransactionType;
  amount: number;
  count: number;
}

function CatTooltip(props: TooltipContentProps & { theme: ChartTheme }) {
  const row = rowOf<CatRow>(props.payload);
  if (!props.active || !row) return null;
  return (
    <TipBox
      title={row.label}
      rows={[
        { key: 'a', label: FUND_TX_TYPE_LABEL[row.type], value: formatVND(row.amount), color: seriesColor(props.theme, row.type) },
        { key: 'c', label: 'giao dịch', value: row.count },
      ]}
    />
  );
}

/** Nhãn số tiền ở đầu cột ngang (chữ dùng token chữ, không dùng màu chuỗi) */
function tipLabel(theme: ChartTheme) {
  return (p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown }) => {
    const v = num(p.value);
    if (v <= 0) return <g />;
    return (
      <text x={num(p.x) + num(p.width) + 6} y={num(p.y) + num(p.height) / 2} dominantBaseline="central" fontSize={11} fontWeight={600} fill={theme.fg}>
        {formatMoneyCompact(v)}
      </text>
    );
  };
}

export function CategoryChart({ byCategory }: { byCategory: FundSummary['byCategory'] }) {
  const theme = useChartTheme();
  const rows = useMemo<CatRow[]>(
    () =>
      [...byCategory]
        .sort((a, b) => (a.type === b.type ? b.amount - a.amount : a.type === 'thu' ? -1 : 1))
        .map((c) => ({ key: `${c.type}:${c.category}`, label: categoryLabel(c.category), type: c.type, amount: c.amount, count: c.count })),
    [byCategory],
  );

  const table = (
    <table className="w-full text-sm">
      <thead className="text-xs text-fg-muted uppercase">
        <tr>
          <th className="py-1 pr-3 text-left font-semibold">Danh mục</th>
          <th className="py-1 pr-3 text-left font-semibold">Loại</th>
          <th className="py-1 pr-3 text-right font-semibold">Số GD</th>
          <th className="py-1 text-right font-semibold">Số tiền</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="py-1 pr-3">{r.label}</td>
            <td className="py-1 pr-3">{FUND_TX_TYPE_LABEL[r.type]}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{r.count}</td>
            <td className="py-1 text-right tabular-nums">{formatVND(r.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <ChartFrame title="Theo danh mục" description="Tổng tiền từng danh mục thu và chi." legend={<TxLegend theme={theme} />} table={table}>
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-fg-muted">Chưa có giao dịch nào.</p>
      ) : (
        <ResponsiveContainer width="100%" height={rows.length * 32 + 16}>
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 64, bottom: 4, left: 0 }} barCategoryGap={6}>
            <CartesianGrid horizontal={false} stroke={theme.border} strokeOpacity={0.8} />
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="label"
              width={176}
              interval={0}
              axisLine={false}
              tickLine={false}
              tick={{ fill: theme.fg, fontSize: 12, width: 400 }}
              tickFormatter={(v: string) => (v.length > 26 ? `${v.slice(0, 25)}…` : v)}
            />
            <Tooltip cursor={{ fill: theme.border, fillOpacity: 0.3 }} content={(p) => <CatTooltip {...p} theme={theme} />} isAnimationActive={false} />
            <Bar dataKey="amount" name="Số tiền" barSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.key} fill={seriesColor(theme, r.type)} />
              ))}
              <LabelList dataKey="amount" content={tipLabel(theme)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
}
