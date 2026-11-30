"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RepeatIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge, statusLabel } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatInterval, formatMoney } from "@/lib/money";

type Subscription = Schema<"AdminSubscriptionOut">;
const STATUSES = ["incomplete", "trialing", "active", "past_due", "canceled"] as const;
const LIVE = new Set(["incomplete", "trialing", "active", "past_due"]);

export function SubscriptionsList() {
  const [status, setStatus] = useState<(typeof STATUSES)[number] | "">("");
  const [openId, setOpenId] = useState<number | null>(null);
  const { query, rows } = useAdminList(adminKeys.subscriptions.list({ status }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/subscriptions", { params: { query: { status: orUndefined(status), after, limit: ADMIN_PAGE_SIZE } } })),
  );

  return (
    <>
      <PageHeader title="Subscriptions" description="Recurring plans: renewals, dunning and cancellations." />
      <FilterBar>
        <FilterField label="Status" htmlFor="subscription-status">
          <NativeSelect
            id="subscription-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            placeholder="All statuses"
            options={enumOptions(STATUSES)}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={6}
        noun="subscriptions"
        caption="Subscriptions"
        head={
          <>
            <TableHead>Customer</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Next charge</TableHead>
            <TableHead>Started</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={
          status ? (
            <EmptyState title={`No ${statusLabel(status).toLowerCase()} subscriptions`} />
          ) : (
            <EmptyState icon={<RepeatIcon aria-hidden />} title="No subscriptions yet" />
          )
        }
      >
        {rows.map((s) => (
          <SubscriptionRow key={s.id} subscription={s} onOpen={() => setOpenId(s.id)} />
        ))}
      </AdminTable>
      <SubscriptionSheet id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function planLabel(s: Pick<Subscription, "unit_amount_cents" | "currency" | "interval" | "interval_count" | "quantity">): string {
  const amount = formatMoney(s.unit_amount_cents * s.quantity, s.currency);
  return `${amount} / ${formatInterval(s.interval, s.interval_count)}${s.quantity > 1 ? ` (${s.quantity} seats)` : ""}`;
}

function SubscriptionRow({ subscription: s, onOpen }: { subscription: Subscription; onOpen: () => void }) {
  return (
    <TableRow>
      <TableCell className="max-w-56">
        <Link href={`/admin/customers/${s.user_id}`} className="block truncate hover:underline">
          {s.user_email}
        </Link>
      </TableCell>
      <TableCell>
        <span className="font-medium">{s.product_name}</span>
        <p className="text-xs text-muted-foreground">{planLabel(s)}</p>
      </TableCell>
      <TableCell>
        <StatusBadge status={s.status} />
        {s.cancel_at_period_end && s.status !== "canceled" ? <p className="mt-1 text-xs text-muted-foreground">Cancels at period end</p> : null}
        {s.status === "past_due" && s.next_retry_at ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Retry {s.retry_count + 1} <DateTime value={s.next_retry_at} format="relative" />
          </p>
        ) : null}
      </TableCell>
      <TableCell>
        {s.next_charge_at && s.next_charge_amount_cents !== null ? (
          <>
            <Money cents={s.next_charge_amount_cents} currency={s.currency} />
            <p className="text-xs text-muted-foreground">
              <DateTime value={s.next_charge_at} />
            </p>
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <DateTime value={s.created_at} />
      </TableCell>
      <TableCell className="text-right">
        <Button variant="outline" size="sm" onClick={onOpen} aria-label={`Manage ${s.user_email}'s ${s.product_name}`}>
          Manage
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function SubscriptionActions({ subscription: s }: { subscription: Subscription }) {
  const queryClient = useQueryClient();
  if (!LIVE.has(s.status)) return null;
  const who = `${s.user_email}'s ${s.product_name}`;
  const done = async (message: string) => {
    await queryClient.invalidateQueries({ queryKey: adminKeys.subscriptions.all });
    void queryClient.invalidateQueries({ queryKey: adminKeys.customers.detail(s.user_id) });
    toast.success(message);
  };
  return (
    <>
      {s.status === "past_due" ? (
        <ConfirmAction
          trigger="Retry payment"
          triggerLabel={`Retry payment for ${who}`}
          title="Retry the payment now?"
          description={`Charges ${s.next_charge_amount_cents !== null ? formatMoney(s.next_charge_amount_cents, s.currency) : "the renewal"} to the customer's saved card right away instead of waiting for the next scheduled retry.`}
          confirmLabel="Retry payment"
          pendingLabel="Retrying…"
          onConfirm={async () => {
            unwrap(await api.POST("/api/v1/admin/subscriptions/{subscription_id}/retry", { params: { path: { subscription_id: s.id } } }));
            await done("Payment retry started");
          }}
        />
      ) : null}
      {!s.cancel_at_period_end ? (
        <ConfirmAction
          trigger="Cancel at period end"
          triggerLabel={`Cancel ${who} at period end`}
          title="Cancel at the end of the period?"
          description={
            <>
              {who} stays active until <DateTime value={s.current_period_end} /> and then ends. No further charges.
            </>
          }
          confirmLabel="Cancel at period end"
          pendingLabel="Canceling…"
          destructive
          onConfirm={async () => {
            unwrap(
              await api.POST("/api/v1/admin/subscriptions/{subscription_id}/cancel", {
                params: { path: { subscription_id: s.id } },
                body: { at_period_end: true },
              }),
            );
            await done("Subscription will cancel at period end");
          }}
        />
      ) : null}
      <ConfirmAction
        trigger="Cancel now"
        triggerLabel={`Cancel ${who} now`}
        triggerVariant="destructive"
        title="Cancel immediately?"
        description={`${who} ends now and access stops. Nothing is refunded automatically; refund the last order separately if needed. This can't be undone.`}
        confirmLabel="Cancel now"
        pendingLabel="Canceling…"
        destructive
        onConfirm={async () => {
          unwrap(
            await api.POST("/api/v1/admin/subscriptions/{subscription_id}/cancel", {
              params: { path: { subscription_id: s.id } },
              body: { at_period_end: false },
            }),
          );
          await done("Subscription canceled");
        }}
      />
    </>
  );
}

function SubscriptionSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const detail = useQuery({
    queryKey: adminKeys.subscriptions.detail(id ?? 0),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/subscriptions/{subscription_id}", { params: { path: { subscription_id: id! } } })),
    enabled: id !== null,
  });
  const s = detail.data;
  return (
    <Sheet open={id !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{s ? s.product_name : "Subscription"}</SheetTitle>
          <SheetDescription>{s ? `${s.user_email} · ${planLabel(s)}` : "Loading…"}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-6">
          {detail.isPending ? (
            <Skeleton className="h-64" />
          ) : detail.isError ? (
            <ErrorState error={detail.error} onRetry={() => detail.refetch()} isRetrying={detail.isFetching} />
          ) : s ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={s.status} />
                <span className="text-sm text-muted-foreground">
                  Period <DateTime value={s.current_period_start} /> – <DateTime value={s.current_period_end} />
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <SubscriptionActions subscription={s} />
              </div>
              <section aria-labelledby="sub-history">
                <h3 id="sub-history" className="mb-2 text-sm font-semibold">
                  History
                </h3>
                {s.events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No events.</p>
                ) : (
                  <ol className="flex flex-col gap-2 border-l pl-4">
                    {[...s.events].reverse().map((e) => (
                      <li key={e.id} className="text-sm">
                        <span className="font-medium">
                          {e.from_status ? `${statusLabel(e.from_status)} → ` : ""}
                          {statusLabel(e.to_status)}
                        </span>
                        <span className="text-muted-foreground"> · {e.reason.replace(/_/g, " ")}</span>
                        <p className="text-xs text-muted-foreground">
                          <DateTime value={e.created_at} format="datetime" />
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <section aria-labelledby="sub-renewals">
                <h3 id="sub-renewals" className="mb-2 text-sm font-semibold">
                  Renewal orders
                </h3>
                {s.renewal_orders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No renewals yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y text-sm">
                    {s.renewal_orders.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                        <Link href={`/admin/orders/${o.id}`} className="font-mono hover:underline">
                          {o.number}
                        </Link>
                        <StatusBadge status={o.status} />
                        <Money cents={o.total_cents} currency={o.currency} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
