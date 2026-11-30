"use client";

import { useQuery } from "@tanstack/react-query";
import { ActivityIcon, CreditCardIcon, ReceiptIcon, RepeatIcon, TrendingDownIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CategoryBarChart, TimeSeriesChart } from "@/components/admin/charts";
import { DateRangePicker } from "@/components/admin/date-range-picker";
import { Section } from "@/components/admin/section";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatShortDay, presetRange, type DateRange } from "@/lib/admin/date-range";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount, formatPercent } from "@/lib/admin/money-input";
import { useToday } from "@/lib/admin/today";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";

type Metrics = Schema<"Metrics">;

const FUNNEL_LABELS: Record<Schema<"FunnelStep">["step"], string> = {
  page_view: "Visited",
  add_to_cart: "Added to cart",
  checkout_started: "Started checkout",
  order_paid: "Paid",
};

export function AdminDashboard() {
  const today = useToday();
  return (
    <>
      <PageHeader title="Dashboard" description="Revenue, orders, subscriptions, churn, refunds and the purchase funnel." />
      {today ? <DashboardBody today={today} /> : <DashboardSkeleton />}
    </>
  );
}

function DashboardBody({ today }: { today: string }) {
  const [range, setRange] = useState<DateRange>(() => presetRange("30d", today));
  const metrics = useQuery({
    queryKey: adminKeys.metrics(range.from, range.to),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/metrics", { params: { query: { from: range.from, to: range.to } } })),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="flex flex-col gap-6">
      <DateRangePicker value={range} onChange={setRange} today={today} />
      {metrics.isPending ? (
        <DashboardSkeleton />
      ) : metrics.isError && !metrics.data ? (
        <ErrorState error={metrics.error} onRetry={() => metrics.refetch()} isRetrying={metrics.isFetching} />
      ) : (
        <MetricsView data={metrics.data} refreshing={metrics.isFetching} />
      )}
    </div>
  );
}

function MetricsView({ data, refreshing }: { data: Metrics; refreshing: boolean }) {
  const currency = data.currency;
  const money = (cents: number) => formatMoney(cents, currency);
  const compact = (cents: number) => formatMoney(cents, currency, { notation: "compact" });
  const hasActivity = data.totals.orders > 0 || data.days.some((d) => d.gross_cents > 0 || d.refunds_cents > 0);

  return (
    <div className="flex flex-col gap-6" aria-busy={refreshing || undefined}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Net revenue"
          icon={<CreditCardIcon />}
          value={<Money cents={data.totals.net_cents} currency={currency} />}
          hint={<>Gross {money(data.totals.gross_cents)}</>}
        />
        <StatCard label="Orders" icon={<ReceiptIcon />} value={formatCount(data.totals.orders)} hint="Paid in range" />
        <StatCard label="MRR" icon={<ActivityIcon />} value={<Money cents={data.mrr_cents} currency={currency} />} hint="Now, at list price" />
        <StatCard
          label="Active subscriptions"
          icon={<RepeatIcon />}
          value={formatCount(data.active_subscriptions)}
          hint="Active or past due, now"
        />
        <StatCard
          label="Churn"
          icon={<TrendingDownIcon />}
          value={formatPercent(data.churn.rate)}
          hint={`${formatCount(data.churn.churned)} of ${formatCount(data.churn.active_at_start)} at start`}
        />
        <StatCard
          label="Refunds"
          icon={<Undo2Icon />}
          value={<Money cents={data.refunds.total_cents} currency={currency} />}
          hint={`${formatCount(data.refunds.count)} ${data.refunds.count === 1 ? "refund" : "refunds"}`}
        />
      </div>

      {!hasActivity ? (
        <EmptyState
          title="No sales in this range"
          description="Paid orders, refunds and subscriptions show up here. Try a longer range."
        />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Revenue by day" description="Net of refunds, by UTC day. Refunds count on the day they were made.">
          <TimeSeriesChart
            data={data.days}
            xKey="day"
            kind="bar"
            series={[
              { key: "net_cents", label: "Net revenue", slot: 1 },
              { key: "refunds_cents", label: "Refunds", slot: 2 },
            ]}
            formatValue={money}
            formatAxis={compact}
            formatX={formatShortDay}
            label={`Net revenue and refunds by day, ${data.from} to ${data.to}`}
          />
        </Section>
        <Section title="Orders by day" description="Paid orders per UTC day.">
          <TimeSeriesChart
            data={data.days}
            xKey="day"
            kind="bar"
            series={[{ key: "orders", label: "Orders", slot: 3 }]}
            formatValue={formatCount}
            formatX={formatShortDay}
            label={`Paid orders by day, ${data.from} to ${data.to}`}
          />
        </Section>
        <Section title="Active subscriptions" description="Live subscriptions at the end of each day.">
          <TimeSeriesChart
            data={data.days}
            xKey="day"
            kind="line"
            series={[{ key: "active_subscriptions", label: "Active subscriptions", slot: 1 }]}
            formatValue={formatCount}
            formatX={formatShortDay}
            label={`Active subscriptions by day, ${data.from} to ${data.to}`}
          />
        </Section>
        <Section title="Cumulative net revenue" description="Running total from the first day of the range.">
          <TimeSeriesChart
            data={data.days}
            xKey="day"
            kind="line"
            series={[{ key: "cumulative_net_cents", label: "Cumulative net revenue", slot: 3 }]}
            formatValue={money}
            formatAxis={compact}
            formatX={formatShortDay}
            label={`Cumulative net revenue, ${data.from} to ${data.to}`}
          />
        </Section>
        <Section title="Top products" description="By revenue in the range.">
          <TopProducts products={data.top_products} currency={currency} />
        </Section>
        <Section title="Purchase funnel" description="Unique visitors reaching each step in the range.">
          <Funnel steps={data.funnel} />
        </Section>
      </div>
    </div>
  );
}

function TopProducts({ products, currency }: { products: Schema<"TopProduct">[]; currency: string }) {
  if (!products.length) return <EmptyState title="No product sales yet" description="Products sold in this range appear here." />;
  return (
    <div className="flex flex-col gap-4">
      <CategoryBarChart
        data={products}
        categoryKey="name"
        valueKey="revenue_cents"
        valueLabel="Revenue"
        formatValue={(cents) => formatMoney(cents, currency)}
        formatAxis={(cents) => formatMoney(cents, currency, { notation: "compact" })}
        details={(p) => [`${formatCount(p.units)} ${p.units === 1 ? "unit" : "units"}`]}
        label={`Top ${products.length} products by revenue; exact numbers in the table below`}
      />
      <Table>
        <caption className="sr-only">Top products by revenue</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">#</TableHead>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">Units</TableHead>
            <TableHead className="text-right">Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p) => (
            <TableRow key={p.product_id}>
              <TableCell className="text-muted-foreground tabular-nums">{p.rank}</TableCell>
              <TableCell className="max-w-56">
                <Link href={`/admin/products/${p.product_id}`} className="font-medium hover:underline">
                  {p.name}
                </Link>
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatCount(p.units)}</TableCell>
              <TableCell className="text-right">
                <Money cents={p.revenue_cents} currency={currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Funnel({ steps }: { steps: Schema<"FunnelStep">[] }) {
  if (!steps.length || steps[0].visitors === 0) {
    return <EmptyState title="No visitors in this range" description="Page views, carts and checkouts appear here." />;
  }
  const rows = steps.map((step) => ({ ...step, label: FUNNEL_LABELS[step.step] }));
  return (
    <div className="flex flex-col gap-4">
      <CategoryBarChart
        data={rows}
        categoryKey="label"
        valueKey="visitors"
        valueLabel="Visitors"
        formatValue={formatCount}
        details={(step) =>
          step.step === "page_view"
            ? []
            : [`${formatPercent(step.rate_from_previous)} of previous step`, `${formatPercent(step.rate_from_start)} of visitors`]
        }
        label="Purchase funnel: visitors at each step; exact numbers in the list below"
      />
      <ol className="flex flex-col gap-2">
        {steps.map((step, i) => (
          <li key={step.step} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{FUNNEL_LABELS[step.step]}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatCount(step.visitors)} visitors
                {i > 0 ? ` · ${formatPercent(step.rate_from_previous)} of previous · ${formatPercent(step.rate_from_start)} overall` : ""}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading metrics">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <StatCard key={i} label="…" value={null} loading />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-80" />
        ))}
      </div>
    </div>
  );
}
