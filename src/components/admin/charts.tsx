"use client";

import { useId, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Chart colors, validated for contrast and color-vision deficiency on light and dark surfaces
 * (teal / orange / blue: the brand teal leads; navy reads as gray at chart sizes). Set as CSS
 * variables on the chart wrapper so dark mode picks its own steps.
 */
export const CHART_COLOR_VARS =
  "[--series-1:#0d9488] [--series-2:#e05a1c] [--series-3:#257de0] dark:[--series-2:#f47230] dark:[--series-3:#338ced]";

export type SeriesSlot = 1 | 2 | 3;

export interface ChartSeries<Row> {
  key: keyof Row & string;
  label: string;
  slot: SeriesSlot;
}

type TimeSeriesChartProps<Row extends Record<string, unknown>> = {
  data: Row[];
  /** The x value (a date string). */
  xKey: keyof Row & string;
  series: ChartSeries<Row>[];
  kind: "bar" | "line";
  /** Format a value for the tooltip and the table ("$1,234.00"). */
  formatValue: (value: number) => string;
  /** Shorter form for the y axis ("$1.2K"). Defaults to formatValue. */
  formatAxis?: (value: number) => string;
  formatX: (x: string) => string;
  /** Accessible summary of what the chart shows. */
  label: string;
  height?: number;
};

const color = (slot: SeriesSlot) => `var(--series-${slot})`;

function ChartTooltip({
  active,
  payload,
  label,
  formatValue,
  formatX,
}: TooltipContentProps<number, string> & { formatValue: (v: number) => string; formatX: (x: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{formatX(String(label))}</p>
      <ul className="flex flex-col gap-0.5">
        {payload.map((item) => (
          <li key={String(item.dataKey)} className="flex items-center gap-2">
            <span aria-hidden className="size-2 rounded-full" style={{ background: item.color }} />
            <span className="text-muted-foreground">{item.name}</span>
            <span className="ml-auto pl-3 font-medium tabular-nums">{formatValue(Number(item.value))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A day-by-day bar or line chart (recharts) with a hover tooltip, a legend when there is more
 * than one series, and a "Table" toggle that shows the same numbers as a table (for screen
 * readers, and anyone who wants exact values).
 */
export function TimeSeriesChart<Row extends Record<string, unknown>>({
  data,
  xKey,
  series,
  kind,
  formatValue,
  formatAxis,
  formatX,
  label,
  height = 240,
}: TimeSeriesChartProps<Row>) {
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const axis = formatAxis ?? formatValue;
  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: 0 },
    accessibilityLayer: true,
  };
  const grid = <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />;
  const xAxis = (
    <XAxis
      dataKey={xKey as string}
      tickFormatter={(x) => formatX(String(x))}
      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
      tickLine={false}
      axisLine={{ stroke: "var(--border)" }}
      minTickGap={24}
    />
  );
  const yAxis = (
    <YAxis
      tickFormatter={(v) => axis(Number(v))}
      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
      tickLine={false}
      axisLine={false}
      width={64}
      allowDecimals={false}
    />
  );
  const tooltip = (
    <Tooltip
      cursor={kind === "bar" ? { fill: "var(--muted)", opacity: 0.6 } : { stroke: "var(--muted-foreground)", strokeWidth: 1 }}
      content={(props) => <ChartTooltip {...(props as TooltipContentProps<number, string>)} formatValue={formatValue} formatX={formatX} />}
    />
  );

  return (
    <div className={cn("flex flex-col gap-2", CHART_COLOR_VARS)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {series.length > 1 ? (
          <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Legend">
            {series.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm" style={{ background: color(s.slot) }} />
                {s.label}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable((v) => !v)}
        >
          {showTable ? "Show chart" : "Show table"}
        </Button>
      </div>
      {showTable ? (
        <div id={tableId} className="max-h-72 overflow-auto rounded-lg border">
          <Table>
            <caption className="sr-only">{label}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                {series.map((s) => (
                  <TableHead key={s.key} className="text-right">
                    {s.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((row) => (
                <TableRow key={String(row[xKey])}>
                  <TableCell>{formatX(String(row[xKey]))}</TableCell>
                  {series.map((s) => (
                    <TableCell key={s.key} className="text-right tabular-nums">
                      {formatValue(Number(row[s.key]))}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div id={tableId} role="figure" aria-label={label} style={{ height }} className="w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            {kind === "bar" ? (
              <BarChart {...common} barCategoryGap={data.length > 60 ? 1 : "20%"}>
                {grid}
                {xAxis}
                {yAxis}
                {tooltip}
                {series.map((s) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key as string}
                    name={s.label}
                    fill={color(s.slot)}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            ) : (
              <LineChart {...common}>
                {grid}
                {xAxis}
                {yAxis}
                {tooltip}
                {series.map((s) => (
                  <Line
                    key={s.key}
                    dataKey={s.key as string}
                    name={s.label}
                    stroke={color(s.slot)}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                    type="monotone"
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

type CategoryBarChartProps<Row extends Record<string, unknown>> = {
  data: Row[];
  /** The bar's label (product name, funnel step). */
  categoryKey: keyof Row & string;
  /** The bar's length. */
  valueKey: keyof Row & string;
  /** What the value is, for the tooltip ("Revenue", "Visitors"). */
  valueLabel: string;
  slot?: SeriesSlot;
  formatValue: (value: number) => string;
  /** Shorter form for the axis. Defaults to formatValue. */
  formatAxis?: (value: number) => string;
  /** Extra tooltip lines for a row ("42.0% of previous"). */
  details?: (row: Row) => string[];
  /** Accessible summary; the exact numbers are in the table or list next to the chart. */
  label: string;
};

/**
 * Horizontal bars, one per category (recharts), with a hover/focus tooltip. Used for rankings and
 * the funnel, where a time axis makes no sense. Pair it with a table or list of the same numbers:
 * the chart is a figure, the text is what screen readers and exact readers use.
 */
export function CategoryBarChart<Row extends Record<string, unknown>>({
  data,
  categoryKey,
  valueKey,
  valueLabel,
  slot = 1,
  formatValue,
  formatAxis,
  details,
  label,
}: CategoryBarChartProps<Row>) {
  const height = data.length * 36 + 32;
  return (
    <div role="figure" aria-label={label} style={{ height }} className={cn("w-full min-w-0", CHART_COLOR_VARS)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} accessibilityLayer barCategoryGap="20%">
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis
            type="number"
            tickFormatter={(v) => (formatAxis ?? formatValue)(Number(v))}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey={categoryKey as string}
            width={120}
            tick={{ fill: "var(--foreground)", fontSize: 12 }}
            tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(props) => {
              const { active, payload } = props as TooltipContentProps<number, string>;
              const item = payload?.[0];
              if (!active || !item) return null;
              const row = item.payload as Row;
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                  <p className="mb-1 font-medium">{String(row[categoryKey])}</p>
                  <p className="flex items-center gap-2">
                    <span aria-hidden className="size-2 rounded-full" style={{ background: color(slot) }} />
                    <span className="text-muted-foreground">{valueLabel}</span>
                    <span className="ml-auto pl-3 font-medium tabular-nums">{formatValue(Number(row[valueKey]))}</span>
                  </p>
                  {details?.(row).map((line) => (
                    <p key={line} className="text-muted-foreground">
                      {line}
                    </p>
                  ))}
                </div>
              );
            }}
          />
          <Bar
            dataKey={valueKey as string}
            name={valueLabel}
            fill={color(slot)}
            radius={[0, 4, 4, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
