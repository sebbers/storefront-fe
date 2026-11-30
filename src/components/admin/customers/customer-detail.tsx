"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GiftIcon, LogOutIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { DetailList } from "@/components/admin/detail-list";
import { DetailPageSkeleton } from "@/components/admin/detail-skeleton";
import { PriceSelect, ProductSelect } from "@/components/admin/product-picker";
import { Section } from "@/components/admin/section";
import { StatusBadge } from "@/components/admin/status-badge";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminKeys } from "@/lib/admin/keys";
import { api, newIdempotencyKey, type Schema } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

type Customer = Schema<"AdminCustomerDetail">;

export function CustomerDetail({ customerId }: { customerId: number }) {
  const customer = useQuery({
    queryKey: adminKeys.customers.detail(customerId),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/customers/{customer_id}", { params: { path: { customer_id: customerId } } })),
  });

  if (customer.isPending) return <DetailPageSkeleton />;
  if (customer.isError) {
    return (
      <>
        <PageHeader eyebrow={<BackLink href="/admin/customers">Customers</BackLink>} title="Customer" />
        <ErrorState
          error={customer.error}
          title={asApiError(customer.error).isNotFound ? "Customer not found" : undefined}
          onRetry={() => customer.refetch()}
          isRetrying={customer.isFetching}
        />
      </>
    );
  }
  const c = customer.data;
  return (
    <>
      <PageHeader
        eyebrow={<BackLink href="/admin/customers">Customers</BackLink>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.name || c.email} {c.role === "admin" ? <StatusBadge status="admin" /> : null}
          </span>
        }
        description={c.email}
        actions={<GrantProduct customer={c} />}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <RecentOrders customer={c} />
          <Subscriptions customer={c} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Account">
            <DetailList
              className="sm:grid-cols-1"
              items={[
                { label: "Email", value: <>{c.email} {c.email_verified ? null : <StatusBadge status="pending" label="Unverified" />}</> },
                { label: "Joined", value: <DateTime value={c.created_at} /> },
                { label: "Orders", value: c.orders_count },
                { label: "Total spent", value: <Money cents={c.total_spent_cents} currency={c.currency} /> },
                { label: "Stripe customer", value: c.stripe_customer_id ? <code className="font-mono text-xs">{c.stripe_customer_id}</code> : "—" },
              ]}
            />
          </Section>
          <Sessions customer={c} />
          <PaymentMethods customer={c} />
        </div>
      </div>
    </>
  );
}

function RecentOrders({ customer: c }: { customer: Customer }) {
  return (
    <Section
      title="Recent orders"
      actions={
        c.orders_count > 0 ? (
          <span className="flex items-center gap-3 text-sm">
            {c.orders_count > c.recent_orders.length ? (
              <span className="text-muted-foreground">
                {c.recent_orders.length} of {c.orders_count}
              </span>
            ) : null}
            <Link href={`/admin/customers/${c.id}/orders`} className="font-medium underline-offset-4 hover:underline">
              View all {c.orders_count} {c.orders_count === 1 ? "order" : "orders"}
            </Link>
          </span>
        ) : null
      }
    >
      {c.recent_orders.length === 0 ? (
        <EmptyState title="No orders yet" />
      ) : (
        <Table>
          <caption className="sr-only">Recent orders</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {c.recent_orders.map((o) => (
              <TableRow key={o.id}>
                <TableCell>
                  <Link href={`/admin/orders/${o.id}`} className="font-mono font-medium hover:underline">
                    {o.number}
                  </Link>
                  <p className="text-xs text-muted-foreground capitalize">{o.kind}</p>
                </TableCell>
                <TableCell>
                  <StatusBadge status={o.status} />
                </TableCell>
                <TableCell>
                  <DateTime value={o.created_at} />
                </TableCell>
                <TableCell className="text-right">
                  <Money cents={o.total_cents} currency={o.currency} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function Subscriptions({ customer: c }: { customer: Customer }) {
  return (
    <Section title="Subscriptions">
      {c.subscriptions.length === 0 ? (
        <EmptyState title="No subscriptions" />
      ) : (
        <Table>
          <caption className="sr-only">Subscriptions</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Current period</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {c.subscriptions.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link href={`/admin/products/${s.product_id}`} className="font-medium hover:underline">
                    {s.product_name}
                  </Link>
                  {s.quantity > 1 ? <span className="text-muted-foreground"> × {s.quantity}</span> : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={s.status} />
                  {s.cancel_at_period_end ? <p className="mt-1 text-xs text-muted-foreground">Cancels at period end</p> : null}
                </TableCell>
                <TableCell>
                  <DateTime value={s.current_period_start} /> – <DateTime value={s.current_period_end} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function Sessions({ customer: c }: { customer: Customer }) {
  const queryClient = useQueryClient();
  return (
    <Section
      title="Active sessions"
      actions={
        c.active_sessions.length ? (
          <ConfirmAction
            trigger={
              <>
                <LogOutIcon aria-hidden /> Revoke all
              </>
            }
            triggerLabel="Revoke all sessions"
            title={`Sign ${c.name || c.email} out everywhere?`}
            description={`Ends all ${c.active_sessions.length} active ${c.active_sessions.length === 1 ? "session" : "sessions"}. They'll need to log in again on every device.`}
            confirmLabel="Revoke all sessions"
            pendingLabel="Revoking…"
            destructive
            onConfirm={async () => {
              const result = unwrap(
                await api.POST("/api/v1/admin/customers/{customer_id}/sessions/revoke", { params: { path: { customer_id: c.id } } }),
              );
              await queryClient.invalidateQueries({ queryKey: adminKeys.customers.detail(c.id) });
              toast.success(`Revoked ${result.revoked} ${result.revoked === 1 ? "session" : "sessions"}`);
            }}
          />
        ) : null
      }
    >
      {c.active_sessions.length === 0 ? (
        <EmptyState title="No active sessions" description="Signed out on every device." />
      ) : (
        <ul className="flex flex-col divide-y">
          {c.active_sessions.map((s) => (
            <li key={s.id} className="flex flex-col gap-0.5 py-2 text-sm first:pt-0 last:pb-0">
              <span className="truncate" title={s.user_agent ?? undefined}>
                {s.user_agent ?? "Unknown device"}
              </span>
              <span className="text-xs text-muted-foreground">
                {s.ip ?? "Unknown IP"} · last seen <DateTime value={s.last_seen_at} format="relative" /> · expires{" "}
                <DateTime value={s.expires_at} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function PaymentMethods({ customer: c }: { customer: Customer }) {
  return (
    <Section title="Payment methods">
      {c.payment_methods.length === 0 ? (
        <EmptyState title="No saved cards" />
      ) : (
        <ul className="flex flex-col gap-2">
          {c.payment_methods.map((pm) => (
            <li key={pm.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <span className="capitalize">{pm.brand}</span> {pm.last4 ? `•••• ${pm.last4}` : ""}
                {pm.exp_month && pm.exp_year ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · exp {String(pm.exp_month).padStart(2, "0")}/{pm.exp_year}
                  </span>
                ) : null}
              </span>
              {pm.is_default ? <StatusBadge status="active" label="Default" /> : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function GrantProduct({ customer: c }: { customer: Customer }) {
  const queryClient = useQueryClient();
  const [productId, setProductId] = useState<number | null>(null);
  const [priceId, setPriceId] = useState<number | null>(null);
  const [key, setKey] = useState(newIdempotencyKey);
  const [missing, setMissing] = useState(false);

  return (
    <ConfirmAction
      trigger={
        <>
          <GiftIcon aria-hidden /> Grant product
        </>
      }
      triggerVariant="default"
      title={`Grant a product to ${c.name || c.email}`}
      description={
        <div className="flex flex-col gap-4 text-left text-foreground">
          <p className="text-muted-foreground">
            Creates a free redemption order and delivers the product (license key, download or subscription) as if they had
            bought it.
          </p>
          <ProductSelect
            value={productId}
            onChange={(id) => {
              setProductId(id);
              setPriceId(null);
            }}
            error={missing && productId === null ? "Choose a product" : null}
          />
          <PriceSelect productId={productId} value={priceId} onChange={setPriceId} error={missing && priceId === null ? "Choose a price" : null} />
        </div>
      }
      confirmLabel="Grant product"
      pendingLabel="Granting…"
      onConfirm={async () => {
        if (productId === null || priceId === null) {
          setMissing(true);
          throw new Error("Choose a product and a price");
        }
        const order = unwrap(
          await api.POST("/api/v1/admin/customers/{customer_id}/grant", {
            params: { path: { customer_id: c.id }, header: { "Idempotency-Key": key } },
            body: { price_id: priceId },
          }),
        );
        setKey(newIdempotencyKey());
        setProductId(null);
        setPriceId(null);
        setMissing(false);
        await queryClient.invalidateQueries({ queryKey: adminKeys.customers.detail(c.id) });
        void queryClient.invalidateQueries({ queryKey: adminKeys.orders.all });
        toast.success(`Granted: order ${order.number}`);
      }}
    />
  );
}
