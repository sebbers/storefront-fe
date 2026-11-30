"use client";

import { ArrowLeftIcon, DownloadIcon, KeyRoundIcon, PackageSearchIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableCode } from "@/components/ui/copy-button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrder, type OrderDetail } from "@/lib/account/hooks";
import { asApiError } from "@/lib/errors";

import { DetailSkeleton } from "./detail-skeleton";
import { OrderStatusBadge } from "./status-badges";

const KIND_LABEL: Record<OrderDetail["kind"], string> = {
  checkout: "Purchase",
  renewal: "Subscription renewal",
  redemption: "Redeemed code",
  invoice: "Usage invoice",
};

const PAYMENT_STATUS: Record<OrderDetail["payments"][number]["status"], { label: string; variant: "success" | "warning" | "destructive" | "secondary" | "info" }> = {
  succeeded: { label: "Succeeded", variant: "success" },
  processing: { label: "Processing", variant: "info" },
  requires_action: { label: "Needs authentication", variant: "warning" },
  failed: { label: "Failed", variant: "destructive" },
  canceled: { label: "Canceled", variant: "secondary" },
};

export function OrderDetailPage({ number }: { number: string }) {
  const order = useOrder(number);
  const back = (
    <Link href="/account/orders" className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 w-fit" })}>
      <ArrowLeftIcon aria-hidden />
      All orders
    </Link>
  );

  if (order.isPending) return <DetailSkeleton />;
  if (order.isError) {
    if (asApiError(order.error).isNotFound) {
      return (
        <div className="flex flex-col gap-4">
          {back}
          <EmptyState
            icon={<PackageSearchIcon aria-hidden />}
            title="Order not found"
            description={`There's no order ${number} on your account.`}
            action={
              <Link href="/account/orders" className={buttonVariants()}>
                View your orders
              </Link>
            }
          />
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorState error={order.error} onRetry={() => order.refetch()} isRetrying={order.isFetching} />
      </div>
    );
  }

  const o = order.data;
  return (
    <div className="flex flex-col gap-6">
      {back}
      <PageHeader
        eyebrow={KIND_LABEL[o.kind] ?? o.kind}
        title={<span className="font-mono">{o.number}</span>}
        description={
          <>
            Placed <DateTime value={o.created_at} format="datetime" />
            {o.paid_at ? (
              <>
                {" "}
                · paid <DateTime value={o.paid_at} format="datetime" />
              </>
            ) : null}
          </>
        }
        actions={<OrderStatusBadge status={o.status} />}
      />

      {o.status === "refunded" || o.status === "partially_refunded" ? (
        <Alert variant="info">
          <RotateCcwIcon aria-hidden />
          <AlertTitle>{o.status === "refunded" ? "This order was refunded" : "Part of this order was refunded"}</AlertTitle>
          <AlertDescription>
            {o.status === "refunded"
              ? "The full amount went back to your card. License keys from this order no longer work."
              : "A partial refund went back to your card."}{" "}
            Refunds take 5–10 business days to appear on your statement.
          </AlertDescription>
        </Alert>
      ) : null}
      {o.status === "pending" ? (
        <Alert variant="warning">
          <AlertTitle>Waiting for payment</AlertTitle>
          <AlertDescription>License keys and downloads appear here once the payment goes through.</AlertDescription>
        </Alert>
      ) : null}
      {o.status === "failed" ? (
        <Alert variant="destructive">
          <AlertTitle>The payment failed</AlertTitle>
          <AlertDescription>Nothing was charged. You can place the order again from your cart.</AlertDescription>
        </Alert>
      ) : null}
      {o.license_keys_pending ? (
        <Alert variant="info">
          <KeyRoundIcon aria-hidden />
          <AlertTitle>License keys on the way</AlertTitle>
          <AlertDescription>We&apos;re issuing the remaining keys for this order and will email them as soon as they&apos;re ready.</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y">
            {o.items.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-medium">{item.product_name}</span>
                    <span className="text-sm text-muted-foreground">
                      {item.quantity} × <Money cents={item.unit_amount_cents} currency={o.currency} />
                      {item.price_kind === "recurring" ? " · subscription" : item.price_kind === "usage" ? " · usage" : null}
                    </span>
                  </div>
                  <Money cents={item.line_total_cents} currency={o.currency} className="tabular-nums" />
                </div>
                {item.license_keys.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      {item.license_keys.length === 1 ? "License key" : "License keys"}
                    </span>
                    {item.license_keys.map((key) => (
                      <CopyableCode key={key} value={key} label={`Copy license key for ${item.product_name}`} />
                    ))}
                  </div>
                ) : null}
                {item.download_url ? (
                  <a href={item.download_url} className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })} rel="noopener noreferrer">
                    <DownloadIcon aria-hidden />
                    Download {item.product_name}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
          <Separator />
          <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="text-right tabular-nums">
              <Money cents={o.subtotal_cents} currency={o.currency} />
            </dd>
            {o.discount_cents > 0 ? (
              <>
                <dt className="text-muted-foreground">Discount</dt>
                <dd className="text-right tabular-nums">
                  −<Money cents={o.discount_cents} currency={o.currency} />
                </dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Tax</dt>
            <dd className="text-right tabular-nums">
              <Money cents={o.tax_cents} currency={o.currency} />
            </dd>
            <dt className="font-medium">Total</dt>
            <dd className="text-right font-semibold tabular-nums">
              <Money cents={o.total_cents} currency={o.currency} />
            </dd>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {o.payments.length > 0 ? (
          <Card className="pb-0">
            <CardHeader>
              <CardTitle>Payments</CardTitle>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {o.payments.map((p, i) => {
                  const s = PAYMENT_STATUS[p.status] ?? { label: p.status, variant: "secondary" as const };
                  return (
                    <TableRow key={`${p.created_at}-${i}`}>
                      <TableCell>
                        <DateTime value={p.created_at} />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Badge variant={s.variant}>{s.label}</Badge>
                        {p.failure_message ? <span className="mt-1 block text-xs text-muted-foreground">{p.failure_message}</span> : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <Money cents={p.amount_cents} currency={p.currency} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        ) : null}
        {o.billing_address && o.billing_address.line1 ? (
          <Card>
            <CardHeader>
              <CardTitle>Billing address</CardTitle>
            </CardHeader>
            <CardContent>
              <address className="text-sm leading-6 not-italic">
                {o.billing_address.line1}
                {o.billing_address.line2 ? (
                  <>
                    <br />
                    {o.billing_address.line2}
                  </>
                ) : null}
                <br />
                {[o.billing_address.city, o.billing_address.region, o.billing_address.postal_code].filter(Boolean).join(", ")}
                <br />
                {o.billing_address.country}
              </address>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
