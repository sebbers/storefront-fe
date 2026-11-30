"use client";

import { useQueryClient } from "@tanstack/react-query";
import { GaugeIcon, Loader2Icon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TableLoadMore, TableMessageRow, TableSkeletonRows } from "@/components/ui/data-table";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useInvoices, usePayInvoice, usePublicConfig, useUsage, type AccountUsage } from "@/lib/account/hooks";
import { accountKeys } from "@/lib/account/keys";
import type { AccountInvoice } from "@/lib/account/pending-api";
import { authenticatePayment } from "@/lib/account/stripe";
import { formatQuantity, mergeTierCharges, tierRangeLabel, tierRanges } from "@/lib/account/usage-view";
import { flattenPages, newIdempotencyKey } from "@/lib/api";
import { asApiError, errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/dates";

import { InvoiceStatusBadge } from "./status-badges";

export function UsagePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Usage" description="What your usage-based plans have measured this month, what it will cost, and past invoices." />
      <CurrentUsage />
      <Invoices />
    </div>
  );
}

function CurrentUsage() {
  const usage = useUsage();
  if (usage.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading usage">
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }
  if (usage.isError) return <ErrorState error={usage.error} onRetry={() => usage.refetch()} isRetrying={usage.isFetching} />;
  const u = usage.data;
  if (u.meters.length === 0) {
    return (
      <EmptyState
        icon={<GaugeIcon aria-hidden />}
        title="No usage this month"
        description="When a usage-based plan records activity, it shows up here with an estimate of the charge."
      />
    );
  }
  return (
    <section aria-labelledby="usage-current" className="flex flex-col gap-4">
      <h2 id="usage-current" className="text-lg font-semibold">
        This month
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Estimated charge" value={<Money cents={u.estimated_cents} currency={u.currency} />} hint="Before tax" />
        <StatCard
          label="Billing period"
          value={<DateTime value={`${u.period}-01`} format="month" />}
          hint="Calendar month (UTC), invoiced after it ends"
        />
      </div>
      {u.meters.map((m) => (
        <MeterCard key={`${m.product_name}:${m.meter_key}`} meter={m} currency={u.currency} />
      ))}
    </section>
  );
}

function MeterCard({ meter, currency }: { meter: AccountUsage["meters"][number]; currency: string }) {
  const charges = mergeTierCharges(meter.months);
  const prices = tierRanges(meter.tiers);
  const late = meter.months.length > 1;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{meter.meter_name}</CardTitle>
        <CardDescription>
          {meter.product_name} · {formatQuantity(meter.quantity, meter.unit)} so far ({meter.events.toLocaleString("en-US")}{" "}
          {meter.events === 1 ? "event" : "events"})
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <caption className="sr-only">Charge by tier for {meter.meter_name}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Tier ({meter.unit})</TableHead>
              <TableHead className="text-right">Price per unit</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prices.map((tier) => {
              const used = charges.find((c) => c.from_unit === tier.fromUnit && c.up_to === tier.upTo);
              return (
                <TableRow key={tier.fromUnit} className={used ? undefined : "text-muted-foreground"}>
                  <TableCell>{tierRangeLabel(tier.fromUnit, tier.upTo)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {tier.unitCents === 0 ? "Free" : <Money cents={tier.unitCents} currency={currency} />}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{(used?.units ?? 0).toLocaleString("en-US")}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <Money cents={used?.amount_cents ?? 0} currency={currency} />
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow className="font-medium hover:bg-transparent">
              <TableCell colSpan={3}>Estimated</TableCell>
              <TableCell className="text-right tabular-nums">
                <Money cents={meter.estimated_cents} currency={currency} />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        {late ? (
          <p className="text-xs text-muted-foreground">
            Includes late events from{" "}
            {meter.months
              .slice(0, -1)
              .map((m) => formatDate(`${m.period}-01`, "month"))
              .join(", ")}
            , priced in their own month.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

const INVOICE_COLUMNS = 5;

function Invoices() {
  const invoices = useInvoices();
  const rows = flattenPages(invoices.data?.pages);
  // The invoices endpoint ships with contract v0.3.0; an older API answers 404.
  const unavailable = invoices.isError && asApiError(invoices.error).isNotFound;
  return (
    <section aria-labelledby="usage-invoices" className="flex flex-col gap-4">
      <h2 id="usage-invoices" className="text-lg font-semibold">
        Invoices
      </h2>
      {invoices.isSuccess && rows.length === 0 ? (
        <EmptyState icon={<ReceiptIcon aria-hidden />} title="No invoices yet" description="Each month's usage is invoiced after the month ends." />
      ) : unavailable ? (
        <EmptyState icon={<ReceiptIcon aria-hidden />} title="Invoices aren't available yet" description="Check back soon." />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Order</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.isPending ? (
                <TableSkeletonRows rows={3} columns={INVOICE_COLUMNS} />
              ) : invoices.isError ? (
                <TableMessageRow columns={INVOICE_COLUMNS}>
                  <ErrorState error={invoices.error} onRetry={() => invoices.refetch()} isRetrying={invoices.isFetching} className="m-4" />
                </TableMessageRow>
              ) : (
                rows.map((inv) => <InvoiceRow key={inv.id} invoice={inv} />)
              )}
            </TableBody>
          </Table>
          {invoices.isSuccess ? (
            <TableLoadMore
              count={rows.length}
              hasNextPage={invoices.hasNextPage}
              isFetchingNextPage={invoices.isFetchingNextPage}
              onLoadMore={() => invoices.fetchNextPage()}
              noun={rows.length === 1 ? "invoice" : "invoices"}
            />
          ) : null}
        </Card>
      )}
    </section>
  );
}

function InvoiceRow({ invoice }: { invoice: AccountInvoice }) {
  return (
    <TableRow>
      <TableCell>
        <DateTime value={`${invoice.period}-01`} format="month" />
        {invoice.status === "open" && invoice.next_retry_at ? (
          <span className="block text-xs text-muted-foreground">
            Next attempt <DateTime value={invoice.next_retry_at} />
          </span>
        ) : null}
      </TableCell>
      <TableCell>
        <InvoiceStatusBadge status={invoice.status} />
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        {invoice.order_number ? (
          <Link href={`/account/orders/${encodeURIComponent(invoice.order_number)}`} className="font-mono underline-offset-4 hover:underline">
            {invoice.order_number}
          </Link>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        <Money cents={invoice.total_cents} currency={invoice.currency} />
        {invoice.tax_cents > 0 ? (
          <span className="block text-xs text-muted-foreground">
            incl. <Money cents={invoice.tax_cents} currency={invoice.currency} /> tax
          </span>
        ) : null}
      </TableCell>
      <TableCell className="text-right">{invoice.payable || invoice.payment_action ? <PayNowButton invoice={invoice} /> : null}</TableCell>
    </TableRow>
  );
}

/**
 * Charge the default card for an open invoice now. One Idempotency-Key per attempt: kept while
 * the request is in flight (a double click or retry reuses it), renewed after an outcome so a
 * later "Pay now" is a new attempt. requires_action runs 3-D Secure with Stripe.
 */
export function PayNowButton({ invoice }: { invoice: AccountInvoice }) {
  const pay = usePayInvoice();
  const config = usePublicConfig();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [key, setKey] = useState(newIdempotencyKey);
  const [authenticating, setAuthenticating] = useState(false);
  const label = `Pay ${formatDate(`${invoice.period}-01`, "month")} invoice`;

  async function authenticate(clientSecret: string) {
    if (config.data?.payment_provider !== "stripe") {
      toast.error("Your bank needs you to confirm this payment, which demo mode can't do. Add another card and try again.");
      return;
    }
    setAuthenticating(true);
    try {
      await authenticatePayment(config.data, clientSecret);
      toast.success("Payment confirmed. It can take a moment to show here.");
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: accountKeys.invoices }), 2000);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setAuthenticating(false);
    }
  }

  async function onClick() {
    if (invoice.payment_action) {
      await authenticate(invoice.payment_action.client_secret);
      return;
    }
    try {
      const result = await pay.mutateAsync({ invoiceId: invoice.id, idempotencyKey: key });
      setKey(newIdempotencyKey());
      if (result.outcome === "charged") toast.success("Invoice paid. Thank you!");
      else if (result.outcome === "processing") toast.info("Payment is processing. We'll update the invoice when it clears.");
      else if (result.outcome === "payment_failed") toast.error(result.failure_message ?? "Your card was declined. Try another card.");
      else if (result.outcome === "requires_action" && result.invoice.payment_action) await authenticate(result.invoice.payment_action.client_secret);
    } catch (e) {
      const error = asApiError(e);
      // A 4xx is an answer (already paid, no card): the next click is a new attempt.
      if (error.isClientError) setKey(newIdempotencyKey());
      if (error.code === "no_payment_method") {
        toast.error(error.message, { action: { label: "Add card", onClick: () => router.push("/account/payment-methods") } });
      } else {
        toast.error(error.message);
      }
    }
  }

  const busy = pay.isPending || authenticating;
  return (
    <Button size="sm" onClick={onClick} disabled={busy} aria-label={label}>
      {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      {invoice.payment_action ? "Authenticate" : "Pay now"}
    </Button>
  );
}
