"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

import { BackLink } from "@/components/admin/back-link";
import { DetailList } from "@/components/admin/detail-list";
import { DetailPageSkeleton } from "@/components/admin/detail-skeleton";
import { RefundDialog } from "@/components/admin/orders/refund-dialog";
import { OrderTimeline } from "@/components/admin/orders/order-timeline";
import { Section } from "@/components/admin/section";
import { StatusBadge } from "@/components/admin/status-badge";
import { CopyableCode } from "@/components/ui/copy-button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminKeys } from "@/lib/admin/keys";
import { bpsToPercent } from "@/lib/admin/money-input";
import { isRefundable } from "@/lib/admin/refund";
import { api, type Schema } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

type Order = Schema<"AdminOrderDetail">;

export function OrderDetail({ orderId }: { orderId: number }) {
  const order = useQuery({
    queryKey: adminKeys.orders.detail(orderId),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/orders/{order_id}", { params: { path: { order_id: orderId } } })),
  });
  const refunds = useQuery({
    queryKey: adminKeys.orders.refunds(orderId),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/orders/{order_id}/refunds", { params: { path: { order_id: orderId } } })),
  });
  // A refetch while the dialog is open can make the order non-refundable (a full refund that is
  // pending or done). Keep the dialog mounted until the admin closes it.
  const [refundOpen, setRefundOpen] = useState(false);

  if (order.isPending) return <DetailPageSkeleton />;
  if (order.isError) {
    return (
      <>
        <PageHeader eyebrow={<BackLink href="/admin/orders">Orders</BackLink>} title="Order" />
        <ErrorState
          error={order.error}
          title={asApiError(order.error).isNotFound ? "Order not found" : undefined}
          onRetry={() => order.refetch()}
          isRetrying={order.isFetching}
        />
      </>
    );
  }
  const o = order.data;
  const canRefund = isRefundable(refunds.data, o.status);

  return (
    <>
      <PageHeader
        eyebrow={<BackLink href="/admin/orders">Orders</BackLink>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono">{o.number}</span> <StatusBadge status={o.status} />
          </span>
        }
        description={
          <>
            <span className="capitalize">{o.kind}</span> order, created <DateTime value={o.created_at} format="datetime" />
          </>
        }
        actions={
          refunds.data && (canRefund || refundOpen) ? (
            <RefundDialog orderId={o.id} orderNumber={o.number} summary={refunds.data} onOpenChange={setRefundOpen} />
          ) : null
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <ItemsSection order={o} />
          <PaymentsSection order={o} refundSummary={refunds.data} />
          <LicenseKeysSection order={o} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Customer">
            <DetailList
              className="sm:grid-cols-1"
              items={[
                {
                  label: "Name",
                  value: (
                    <Link href={`/admin/customers/${o.customer.id}`} className="font-medium hover:underline">
                      {o.customer.name || "No name"}
                    </Link>
                  ),
                },
                { label: "Email", value: o.customer.email },
                { label: "Paid", value: <DateTime value={o.paid_at} format="datetime" fallback="Not paid" /> },
                ...(o.subscription_id
                  ? [{ label: "Subscription", value: `#${o.subscription_id}` }]
                  : []),
                ...(o.billing_address ? [{ label: "Billing address", value: <Address value={o.billing_address} /> }] : []),
              ]}
            />
          </Section>
          <Section title="Timeline" description="Order, payment, refund, webhook and admin events, newest first.">
            <OrderTimeline entries={o.timeline} />
          </Section>
        </div>
      </div>
    </>
  );
}

function Address({ value }: { value: Record<string, unknown> }) {
  const order = ["name", "line1", "line2", "city", "state", "region", "postal_code", "country"];
  const lines = order.map((k) => value[k]).filter((v): v is string => typeof v === "string" && v.trim() !== "");
  return lines.length ? <span className="whitespace-pre-line">{lines.join("\n")}</span> : <span className="text-muted-foreground">—</span>;
}

function ItemsSection({ order: o }: { order: Order }) {
  return (
    <Section title="Items">
      <Table>
        <caption className="sr-only">Order items</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Product</TableHead>
            <TableHead className="text-right">Unit</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Discount</TableHead>
            <TableHead className="text-right">Tax</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {o.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="whitespace-normal">
                <Link href={`/admin/products/${item.product_id}`} className="font-medium hover:underline">
                  {item.product_name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {item.price_kind === "recurring" ? "Recurring" : "One-time"}
                  {item.tax_jurisdiction ? ` · ${item.tax_jurisdiction}` : ""}
                  {item.tax_rate_bps !== null ? ` ${bpsToPercent(item.tax_rate_bps)}%` : ""}
                </p>
              </TableCell>
              <TableCell className="text-right">
                <Money cents={item.unit_amount_cents} currency={o.currency} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
              <TableCell className="text-right">
                {item.discount_cents ? <Money cents={-item.discount_cents} currency={o.currency} /> : "—"}
              </TableCell>
              <TableCell className="text-right">
                <Money cents={item.tax_cents} currency={o.currency} />
              </TableCell>
              <TableCell className="text-right">
                <Money cents={item.line_total_cents} currency={o.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          {(
            [
              ["Subtotal", o.subtotal_cents],
              ["Discount", -o.discount_cents],
              ["Tax", o.tax_cents],
              ["Total", o.total_cents],
            ] as const
          ).map(([label, cents]) => (
            <TableRow key={label}>
              <TableCell colSpan={5} className={label === "Total" ? "text-right font-semibold" : "text-right text-muted-foreground"}>
                {label}
              </TableCell>
              <TableCell className={label === "Total" ? "text-right font-semibold" : "text-right"}>
                <Money cents={cents} currency={o.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableFooter>
      </Table>
    </Section>
  );
}

function PaymentsSection({ order: o, refundSummary }: { order: Order; refundSummary?: Schema<"OrderRefundsOut"> }) {
  return (
    <Section
      title="Payments and refunds"
      description={
        refundSummary ? (
          <>
            Paid <Money cents={refundSummary.paid_cents} currency={refundSummary.currency} />, refunded{" "}
            <Money cents={refundSummary.refunded_cents} currency={refundSummary.currency} />
            {refundSummary.pending_cents ? (
              <>
                {" "}
                (+<Money cents={refundSummary.pending_cents} currency={refundSummary.currency} /> pending)
              </>
            ) : null}
            , <Money cents={refundSummary.remaining_cents} currency={refundSummary.currency} /> refundable.
          </>
        ) : undefined
      }
    >
      {o.payments.length === 0 && o.refunds.length === 0 ? (
        <EmptyState title="No payments" description="Nothing was charged for this order." />
      ) : (
        <Table>
          <caption className="sr-only">Payments and refunds</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {o.payments.map((p) => (
              <TableRow key={`p${p.id}`}>
                <TableCell>
                  Payment <span className="text-xs text-muted-foreground capitalize">({p.provider})</span>
                  {p.failure_message ? <p className="text-xs text-destructive">{p.failure_message}</p> : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={p.status} />
                </TableCell>
                <TableCell className="font-mono text-xs">{p.provider_payment_id}</TableCell>
                <TableCell>
                  <DateTime value={p.created_at} format="datetime" />
                </TableCell>
                <TableCell className="text-right">
                  <Money cents={p.amount_cents} currency={p.currency} />
                </TableCell>
              </TableRow>
            ))}
            {o.refunds.map((r) => (
              <TableRow key={`r${r.id}`}>
                <TableCell className="whitespace-normal">
                  Refund
                  {r.reason ? <p className="text-xs text-muted-foreground">{r.reason}</p> : null}
                  {r.failure_message ? <p className="text-xs text-destructive">{r.failure_message}</p> : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                </TableCell>
                <TableCell className="font-mono text-xs">{r.provider_refund_id ?? "—"}</TableCell>
                <TableCell>
                  <DateTime value={r.created_at} format="datetime" />
                </TableCell>
                <TableCell className="text-right">
                  <Money cents={-r.amount_cents} currency={r.currency} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function LicenseKeysSection({ order: o }: { order: Order }) {
  if (!o.items.some((i) => i.delivers_license_key) && o.license_keys.length === 0) return null;
  const names = new Map(o.items.map((i) => [i.id, i.product_name]));
  return (
    <Section title="License keys">
      {o.license_keys.length === 0 ? (
        <EmptyState title="No keys assigned" description="The key pool may have been empty when the order was paid." />
      ) : (
        <ul className="flex flex-col gap-3">
          {o.license_keys.map((k) => (
            <li key={k.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{names.get(k.order_item_id) ?? "Product"}</span>
                {k.revoked_at ? <StatusBadge status="revoked" /> : <StatusBadge status="active" />}
                <span className="text-xs text-muted-foreground">
                  Assigned <DateTime value={k.assigned_at} />
                  {k.revoked_at ? (
                    <>
                      , revoked <DateTime value={k.revoked_at} />
                    </>
                  ) : null}
                </span>
              </div>
              <CopyableCode value={k.key} label="Copy license key" />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
