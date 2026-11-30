"use client";

import { ArrowRightIcon, PackageIcon, RepeatIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useRecentOrders, useSubscriptions } from "@/lib/account/hooks";
import type { AccountSubscription } from "@/lib/account/pending-api";
import { describeSubscription, isLive, sortSubscriptions } from "@/lib/account/subscription-view";
import { useMe, type User } from "@/lib/auth";

import { OrdersTable } from "./orders";
import { SubscriptionStatusBadge } from "./status-badges";
import { VerifyEmailBanner } from "./verify-email-banner";

/** `initialUser` is the server's copy (see AccountPage); useMe() keeps it current. */
export function AccountOverview({ initialUser }: { initialUser: User }) {
  const user = useMe().user ?? initialUser;
  const firstName = user.name.trim().split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={firstName ? `Hi, ${firstName}` : "Overview"} description="Your subscriptions, recent orders and license keys." />
      <VerifyEmailBanner user={user} />
      <ActiveSubscriptions />
      <RecentOrders />
    </div>
  );
}

function SectionCard({ title, href, linkLabel, children }: { title: string; href: string; linkLabel: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardAction>
          <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {linkLabel}
            <ArrowRightIcon aria-hidden />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function ActiveSubscriptions() {
  const subs = useSubscriptions();
  const live = subs.data ? sortSubscriptions(subs.data.filter(isLive)) : [];
  const attention = live.filter((s) => s.status === "past_due" || s.payment_action);
  return (
    <SectionCard title="Active subscriptions" href="/account/subscriptions" linkLabel="Manage">
      {subs.isPending ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading subscriptions">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : subs.isError ? (
        <ErrorState error={subs.error} onRetry={() => subs.refetch()} isRetrying={subs.isFetching} />
      ) : live.length === 0 ? (
        <EmptyState
          icon={<RepeatIcon aria-hidden />}
          title="No active subscriptions"
          description="Plans you subscribe to show here with their next charge."
          className="py-8"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {attention.length > 0 ? (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden />
              <AlertTitle>{attention.length === 1 ? "A subscription needs attention" : `${attention.length} subscriptions need attention`}</AlertTitle>
              <AlertDescription>
                <Link href="/account/subscriptions">Update your card or confirm the payment</Link> to keep access.
              </AlertDescription>
            </Alert>
          ) : null}
          <ul className="flex flex-col divide-y">
            {live.map((s) => (
              <SubscriptionLine key={s.id} subscription={s} />
            ))}
          </ul>
        </div>
      )}
    </SectionCard>
  );
}

function SubscriptionLine({ subscription }: { subscription: AccountSubscription }) {
  const view = describeSubscription(subscription);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col">
        <span className="font-medium">{subscription.product_name}</span>
        <span className="text-sm text-muted-foreground">
          {view.nextCharge ? (
            <>
              Next charge <Money cents={view.nextCharge.amountCents} currency={view.nextCharge.currency} /> on{" "}
              <DateTime value={view.nextCharge.at} />
            </>
          ) : view.endsAt ? (
            <>
              Ends <DateTime value={view.endsAt} />
            </>
          ) : (
            "No upcoming charge"
          )}
        </span>
      </div>
      <SubscriptionStatusBadge subscription={subscription} />
    </li>
  );
}

function RecentOrders() {
  const orders = useRecentOrders(5);
  return (
    <SectionCard title="Recent orders" href="/account/orders" linkLabel="All orders">
      {orders.isSuccess && orders.data.items.length === 0 ? (
        <EmptyState
          icon={<PackageIcon aria-hidden />}
          title="No orders yet"
          description="Receipts and license keys for what you buy are kept here."
          className="py-8"
          action={
            <Link href="/" className={buttonVariants({ size: "sm" })}>
              Browse products
            </Link>
          }
        />
      ) : (
        <OrdersTable
          orders={orders.data?.items ?? []}
          loading={orders.isPending}
          skeletonRows={3}
          error={orders.isError ? <ErrorState error={orders.error} onRetry={() => orders.refetch()} isRetrying={orders.isFetching} className="m-2" /> : null}
        />
      )}
    </SectionCard>
  );
}
