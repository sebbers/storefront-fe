"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { DateRangePicker } from "@/components/admin/date-range-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatShortMonth, presetRange, type DateRange } from "@/lib/admin/date-range";
import { downloadFile } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { useToday } from "@/lib/admin/today";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { centsToDecimalString, currencyDigits } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { DownloadIcon } from "lucide-react";

type Row = Schema<"TaxReportRow">;

/** Per-currency totals of the report (integer sums; never mixes currencies). */
export function taxReportTotals(rows: Row[]) {
  const totals = new Map<string, { orders: number; taxable: number; tax: number; refunded: number; net: number }>();
  for (const r of rows) {
    const t = totals.get(r.currency) ?? { orders: 0, taxable: 0, tax: 0, refunded: 0, net: 0 };
    t.orders += r.order_count;
    t.taxable += r.taxable_cents;
    t.tax += r.tax_cents;
    t.refunded += r.refunded_tax_cents;
    t.net += r.net_tax_cents;
    totals.set(r.currency, t);
  }
  return [...totals.entries()].map(([currency, t]) => ({ currency, ...t }));
}

function toCsv(rows: Row[]): string {
  const money = (cents: number, cur: string) => centsToDecimalString(cents, currencyDigits(cur));
  const lines = ["month,jurisdiction,currency,orders,taxable,tax,refunded_tax,net_tax"];
  for (const r of rows) {
    const j = `"${r.jurisdiction.replace(/"/g, '""')}"`;
    lines.push(
      [r.month.slice(0, 7), j, r.currency, r.order_count, money(r.taxable_cents, r.currency), money(r.tax_cents, r.currency), money(r.refunded_tax_cents, r.currency), money(r.net_tax_cents, r.currency)].join(","),
    );
  }
  return lines.join("\n") + "\n";
}

export function TaxReport() {
  const today = useToday();
  if (!today) return <Skeleton className="h-64" />;
  return <TaxReportBody today={today} />;
}

function TaxReportBody({ today }: { today: string }) {
  const [range, setRange] = useState<DateRange>(() => presetRange("ytd", today));
  const report = useQuery({
    queryKey: adminKeys.tax.report(range.from, range.to),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/tax/report", { params: { query: { from: range.from, to: range.to } } })),
    placeholderData: (prev) => prev,
  });
  const rows = report.data?.rows ?? [];
  const totals = taxReportTotals(rows);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Tax collected on paid orders by jurisdiction and month. Refunds reduce the tax of the month of the original sale.
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DateRangePicker value={range} onChange={setRange} today={today} maxDays={3660} />
        <Button variant="outline" disabled={!rows.length} onClick={() => downloadFile(`tax-report-${range.from}-${range.to}.csv`, toCsv(rows))}>
          <DownloadIcon aria-hidden /> Export CSV
        </Button>
      </div>
      {report.isPending ? (
        <Skeleton className="h-64" />
      ) : report.isError && !report.data ? (
        <ErrorState error={report.error} onRetry={() => report.refetch()} isRetrying={report.isFetching} />
      ) : rows.length === 0 ? (
        <EmptyState title="No tax collected in this range" />
      ) : (
        <div className="rounded-xl border" aria-busy={report.isFetching || undefined}>
          <Table>
            <caption className="sr-only">Tax report by jurisdiction and month</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Jurisdiction</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Refunded tax</TableHead>
                <TableHead className="text-right">Net tax</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.month}-${r.jurisdiction}-${r.currency}`}>
                  <TableCell>{formatShortMonth(r.month)}</TableCell>
                  <TableCell>{r.jurisdiction}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(r.order_count)}</TableCell>
                  <TableCell className="text-right"><Money cents={r.taxable_cents} currency={r.currency} /></TableCell>
                  <TableCell className="text-right"><Money cents={r.tax_cents} currency={r.currency} /></TableCell>
                  <TableCell className="text-right"><Money cents={-r.refunded_tax_cents} currency={r.currency} /></TableCell>
                  <TableCell className="text-right font-medium"><Money cents={r.net_tax_cents} currency={r.currency} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              {totals.map((t) => (
                <TableRow key={t.currency}>
                  <TableCell colSpan={2} className="font-semibold">Total ({t.currency})</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(t.orders)}</TableCell>
                  <TableCell className="text-right"><Money cents={t.taxable} currency={t.currency} /></TableCell>
                  <TableCell className="text-right"><Money cents={t.tax} currency={t.currency} /></TableCell>
                  <TableCell className="text-right"><Money cents={-t.refunded} currency={t.currency} /></TableCell>
                  <TableCell className="text-right font-semibold"><Money cents={t.net} currency={t.currency} /></TableCell>
                </TableRow>
              ))}
            </TableFooter>
          </Table>
        </div>
      )}
    </div>
  );
}
