import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { ClassSummary, Level4 } from '../../../shared/types';
import { formatScore } from '../../../shared/labels';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { cn } from '../../lib/cn';
import { useChartTheme, type ChartTheme } from './chartTheme';
import { HISTOGRAM_BINS, LEVEL_KEYS, LEVEL_KEY_LABEL, histogram, type LevelKey } from './summaryUtils';

/* ------------------------------------------------------------------ */
/* Khung biểu đồ: tiêu đề, chú giải, nút đổi sang bảng số liệu          */
/* ------------------------------------------------------------------ */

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
  /** bảng số liệu tương đương (bản WCAG của biểu đồ) */
  table: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <Card className={cn('flex flex-col', className)}>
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
      <div id={id} className="min-w-0 flex-1">
        {showTable ? <div className="overflow-x-auto scrollbar-thin">{table}</div> : children}
      </div>
      {!showTable && legend && <div className="mt-3">{legend}</div>}
    </Card>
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

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Lấy hàng dữ liệu gốc từ payload tooltip (recharts gắn `payload` = object dữ liệu) */
function rowOf<T>(payload: TooltipContentProps['payload'] | undefined): T | undefined {
  const first = payload?.[0];
  if (!first || first.payload === undefined || first.payload === null) return undefined;
  return first.payload as T;
}

/* ------------------------------------------------------------------ */
/* 1. Phân bố mức học tập / rèn luyện – cột chồng ngang                 */
/* ------------------------------------------------------------------ */

interface LevelRow extends Record<LevelKey, number> {
  group: string;
  total: number;
}

function LevelLegend({ theme }: { theme: ChartTheme }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted" aria-label="Chú giải">
      {LEVEL_KEYS.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: theme.level[k] }} aria-hidden="true" />
          {LEVEL_KEY_LABEL[k]}
        </li>
      ))}
    </ul>
  );
}

function LevelTooltip(props: TooltipContentProps<number, string> & { theme: ChartTheme }) {
  const row = rowOf<LevelRow>(props.payload);
  if (!props.active || !row) return null;
  return (
    <TipBox
      title={`${row.group} · ${row.total} học sinh`}
      rows={LEVEL_KEYS.map((k) => ({
        key: k,
        label: LEVEL_KEY_LABEL[k] + (row.total > 0 ? ` (${Math.round((row[k] / row.total) * 100)}%)` : ''),
        value: row[k],
        color: props.theme.level[k],
      }))}
    />
  );
}

/** Nhãn số bên trong đoạn cột chồng – chỉ vẽ khi đoạn đủ rộng */
function insideLabel(ink: string) {
  return (p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: unknown }) => {
    const v = num(p.value);
    const w = num(p.width);
    const h = num(p.height);
    if (v <= 0 || w < 18) return <g />;
    return (
      <text x={num(p.x) + w / 2} y={num(p.y) + h / 2} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill={ink}>
        {v}
      </text>
    );
  };
}

function LevelDistributionChart({ summary, theme }: { summary: ClassSummary; theme: ChartTheme }) {
  const data = useMemo<LevelRow[]>(() => {
    const mk = (group: string, d: Record<Level4 | 'none', number>): LevelRow => {
      const row = { group, T: d.T ?? 0, K: d.K ?? 0, D: d.D ?? 0, CD: d.CD ?? 0, none: d.none ?? 0, total: 0 };
      row.total = row.T + row.K + row.D + row.CD + row.none;
      return row;
    };
    return [mk('Học tập', summary.distribution.academic), mk('Rèn luyện', summary.distribution.conduct)];
  }, [summary]);
  const empty = data.every((d) => d.total === 0);

  const table = (
    <table className="w-full text-sm">
      <thead className="text-xs text-fg-muted uppercase">
        <tr>
          <th className="py-1 pr-3 text-left font-semibold">Mức</th>
          {data.map((d) => (
            <th key={d.group} className="py-1 pr-3 text-right font-semibold">
              {d.group}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {LEVEL_KEYS.map((k) => (
          <tr key={k}>
            <td className="py-1 pr-3">{LEVEL_KEY_LABEL[k]}</td>
            {data.map((d) => (
              <td key={d.group} className="py-1 pr-3 text-right tabular-nums">
                {d[k]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <ChartFrame title="Phân bố mức học tập và rèn luyện" description="Số học sinh theo từng mức trong kì đang xem." legend={<LevelLegend theme={theme} />} table={table}>
      {empty ? (
        <p className="py-8 text-center text-sm text-fg-muted">Chưa có dữ liệu xếp mức.</p>
      ) : (
        <ResponsiveContainer width="100%" height={2 * 44 + 16}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 0 }} barCategoryGap={14}>
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis type="category" dataKey="group" width={72} axisLine={false} tickLine={false} tick={{ fill: theme.fgMuted, fontSize: 12 }} />
            <Tooltip cursor={{ fill: theme.border, fillOpacity: 0.3 }} content={(p) => <LevelTooltip {...p} theme={theme} />} isAnimationActive={false} />
            {LEVEL_KEYS.map((k) => (
              <Bar
                key={k}
                dataKey={k}
                name={LEVEL_KEY_LABEL[k]}
                stackId="levels"
                fill={theme.level[k]}
                stroke={theme.surface}
                strokeWidth={2}
                barSize={22}
                isAnimationActive={false}
              >
                <LabelList dataKey={k} content={insideLabel(theme.levelInk[k])} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 2. ĐTB từng môn – cột ngang, một chuỗi + chỉ báo số HS dưới 5        */
/* ------------------------------------------------------------------ */

interface SubjectRow {
  subjectId: number;
  name: string;
  short: string;
  average: number | null;
  ge8: number;
  ge65: number;
  ge5: number;
  lt5: number;
}

function SubjectTooltip(props: TooltipContentProps<number, string> & { theme: ChartTheme }) {
  const row = rowOf<SubjectRow>(props.payload);
  if (!props.active || !row) return null;
  return (
    <TipBox
      title={row.name}
      rows={[
        { key: 'avg', label: 'ĐTB môn của lớp', value: row.average === null ? '–' : formatScore(row.average), color: props.theme.series },
        { key: 'ge8', label: 'HS từ 8,0', value: row.ge8 },
        { key: 'ge65', label: 'HS từ 6,5', value: row.ge65 },
        { key: 'ge5', label: 'HS từ 5,0', value: row.ge5 },
        { key: 'lt5', label: 'HS dưới 5,0', value: row.lt5, color: props.theme.danger },
      ]}
    />
  );
}

/** Nhãn ở đầu cột: ĐTB + chấm đỏ kèm số HS dưới 5 (nếu có) */
function tipLabel(rows: ReadonlyArray<SubjectRow>, theme: ChartTheme) {
  return (p: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number }) => {
    const row = p.index !== undefined ? rows[p.index] : undefined;
    if (!row || row.average === null) return <g />;
    const x = num(p.x) + num(p.width) + 6;
    const y = num(p.y) + num(p.height) / 2;
    const valueText = formatScore(row.average);
    const valueWidth = valueText.length * 7 + 4;
    return (
      <g>
        <text x={x} y={y} dominantBaseline="central" fontSize={11} fontWeight={600} fill={theme.fg}>
          {valueText}
        </text>
        {row.lt5 > 0 && (
          <g>
            <circle cx={x + valueWidth + 6} cy={y} r={4} fill={theme.danger} stroke={theme.surface} strokeWidth={2} />
            <text x={x + valueWidth + 13} y={y} dominantBaseline="central" fontSize={10.5} fill={theme.fgMuted}>
              {row.lt5} HS &lt; 5
            </text>
          </g>
        )}
      </g>
    );
  };
}

function SubjectAverageChart({ summary, theme }: { summary: ClassSummary; theme: ChartTheme }) {
  const rows = useMemo<SubjectRow[]>(() => {
    const shortById = new Map(summary.subjects.map((s) => [s.id, s.shortName || s.name]));
    return summary.subjectStats
      .filter((s) => s.kind === 'score')
      .map((s) => ({
        subjectId: s.subjectId,
        name: s.name,
        short: shortById.get(s.subjectId) ?? s.name,
        average: s.average,
        ge8: s.ge8,
        ge65: s.ge65,
        ge5: s.ge5,
        lt5: s.lt5,
      }));
  }, [summary]);
  const commentStats = summary.subjectStats.filter((s) => s.kind === 'comment');
  const hasData = rows.some((r) => r.average !== null);

  const table = (
    <table className="w-full text-sm">
      <thead className="text-xs text-fg-muted uppercase">
        <tr>
          <th className="py-1 pr-3 text-left font-semibold">Môn</th>
          <th className="py-1 pr-3 text-right font-semibold">ĐTB</th>
          <th className="py-1 pr-3 text-right font-semibold">≥ 8,0</th>
          <th className="py-1 pr-3 text-right font-semibold">≥ 6,5</th>
          <th className="py-1 pr-3 text-right font-semibold">≥ 5,0</th>
          <th className="py-1 pr-3 text-right font-semibold">&lt; 5,0</th>
          <th className="py-1 text-right font-semibold">CĐ</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {summary.subjectStats.map((s) => (
          <tr key={s.subjectId}>
            <td className="py-1 pr-3">{s.name}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{s.kind === 'score' ? (s.average === null ? '–' : formatScore(s.average)) : '—'}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{s.kind === 'score' ? s.ge8 : '—'}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{s.kind === 'score' ? s.ge65 : '—'}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{s.kind === 'score' ? s.ge5 : '—'}</td>
            <td className={cn('py-1 pr-3 text-right tabular-nums', s.lt5 > 0 && 'font-semibold text-danger-600')}>{s.kind === 'score' ? s.lt5 : '—'}</td>
            <td className={cn('py-1 text-right tabular-nums', s.cd > 0 && 'font-semibold text-danger-600')}>{s.kind === 'comment' ? s.cd : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const legend = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block size-2.5 rounded-full ring-2 ring-surface" style={{ background: theme.danger }} aria-hidden="true" />
        Số học sinh có ĐTB môn dưới 5,0
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-px" style={{ background: theme.danger }} aria-hidden="true" />
        Ngưỡng 5,0
      </span>
      {commentStats.length > 0 && (
        <span>
          Môn nhận xét:{' '}
          {commentStats.map((s, i) => (
            <span key={s.subjectId}>
              {i > 0 && ' · '}
              {s.name}{' '}
              <span className={cn('font-semibold', s.cd > 0 ? 'text-danger-600' : 'text-fg')}>{s.cd} CĐ</span>
            </span>
          ))}
        </span>
      )}
    </div>
  );

  return (
    <ChartFrame title="Điểm trung bình từng môn" description="ĐTB của cả lớp theo môn điểm số; chấm đỏ là số học sinh dưới 5,0." legend={legend} table={table}>
      {!hasData ? (
        <p className="py-8 text-center text-sm text-fg-muted">Chưa có điểm trung bình môn nào.</p>
      ) : (
        <ResponsiveContainer width="100%" height={rows.length * 30 + 40}>
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 110, bottom: 4, left: 0 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={theme.border} strokeOpacity={0.7} />
            <XAxis
              type="number"
              domain={[0, 10]}
              ticks={[0, 2, 4, 6, 8, 10]}
              tick={{ fill: theme.fgMuted, fontSize: 11 }}
              axisLine={{ stroke: theme.border }}
              tickLine={false}
              tickFormatter={(v: number) => String(v)}
            />
            <YAxis type="category" dataKey="short" width={68} interval={0} axisLine={false} tickLine={false} tick={{ fill: theme.fg, fontSize: 12 }} />
            <Tooltip cursor={{ fill: theme.border, fillOpacity: 0.3 }} content={(p) => <SubjectTooltip {...p} theme={theme} />} isAnimationActive={false} />
            <ReferenceLine x={5} stroke={theme.danger} strokeOpacity={0.6} />
            <Bar dataKey="average" name="ĐTB" fill={theme.series} barSize={16} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList dataKey="average" content={tipLabel(rows, theme)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Histogram ĐTB trung bình các môn của học sinh                     */
/* ------------------------------------------------------------------ */

interface BinRow {
  key: string;
  label: string;
  count: number;
}

function HistTooltip(props: TooltipContentProps<number, string>) {
  const row = rowOf<BinRow>(props.payload);
  if (!props.active || !row) return null;
  return <TipBox title={`ĐTB ${row.label}`} rows={[{ key: 'n', label: 'học sinh', value: row.count }]} />;
}

function StudentAverageHistogram({ summary, theme }: { summary: ClassSummary; theme: ChartTheme }) {
  const { bins, noData } = useMemo(() => histogram(summary.rows), [summary]);
  const total = bins.reduce((s, b) => s + b.count, 0);

  const table = (
    <table className="w-full text-sm">
      <thead className="text-xs text-fg-muted uppercase">
        <tr>
          <th className="py-1 pr-3 text-left font-semibold">Khoảng ĐTB</th>
          <th className="py-1 pr-3 text-right font-semibold">Số HS</th>
          <th className="py-1 text-right font-semibold">Tỉ lệ</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {bins.map((b) => (
          <tr key={b.key}>
            <td className="py-1 pr-3">{b.label}</td>
            <td className="py-1 pr-3 text-right tabular-nums">{b.count}</td>
            <td className="py-1 text-right tabular-nums">{total > 0 ? `${Math.round((b.count / total) * 100)}%` : '–'}</td>
          </tr>
        ))}
        {noData > 0 && (
          <tr>
            <td className="py-1 pr-3 text-fg-muted">Chưa có điểm</td>
            <td className="py-1 pr-3 text-right tabular-nums">{noData}</td>
            <td className="py-1 text-right">–</td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const legend = (
    <p className="text-xs text-fg-muted">
      Tính từ trung bình cộng các ĐTB môn điểm số của mỗi học sinh ({total} học sinh có điểm
      {noData > 0 ? `, ${noData} chưa có điểm` : ''}). Màu đậm dần theo khoảng điểm cao hơn.
    </p>
  );

  return (
    <ChartFrame title="Phân bố điểm trung bình của học sinh" description="Số học sinh theo khoảng ĐTB các môn (ngưỡng 3,5 / 5 / 6,5 / 8 của TT22)." legend={legend} table={table}>
      {total === 0 ? (
        <p className="py-8 text-center text-sm text-fg-muted">Chưa có học sinh nào có điểm trung bình.</p>
      ) : (
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={bins} margin={{ top: 22, right: 8, bottom: 0, left: 8 }} barCategoryGap="30%">
            <XAxis dataKey="label" interval={0} tick={{ fill: theme.fgMuted, fontSize: 11 }} axisLine={{ stroke: theme.border }} tickLine={false} />
            <YAxis hide domain={[0, 'dataMax']} allowDecimals={false} />
            <Tooltip cursor={{ fill: theme.border, fillOpacity: 0.3 }} content={(p) => <HistTooltip {...p} />} isAnimationActive={false} />
            <Bar dataKey="count" name="Số học sinh" barSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {bins.map((b, i) => (
                <Cell key={b.key} fill={theme.ordinal[i] ?? theme.series} />
              ))}
              <LabelList dataKey="count" position="top" fill={theme.fg} fontSize={11} fontWeight={600} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartFrame>
  );
}

/* ------------------------------------------------------------------ */

export default function SummaryCharts({ summary }: { summary: ClassSummary }) {
  const theme = useChartTheme();
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <LevelDistributionChart summary={summary} theme={theme} />
      <SubjectAverageChart summary={summary} theme={theme} />
      <StudentAverageHistogram summary={summary} theme={theme} />
    </div>
  );
}

export { HISTOGRAM_BINS };
