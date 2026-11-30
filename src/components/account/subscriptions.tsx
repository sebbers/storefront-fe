"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CreditCardIcon, Loader2Icon, RepeatIcon, ShieldAlertIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useCancelSubscription, usePublicConfig, useResumeSubscription, useSubscriptions } from "@/lib/account/hooks";
import { accountKeys } from "@/lib/account/keys";
import type { AccountSubscription } from "@/lib/account/pending-api";
import { authenticatePayment } from "@/lib/account/stripe";
import { describeSubscription, periodAmountCents, sortSubscriptions } from "@/lib/account/subscription-view";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/dates";
import { formatInterval } from "@/lib/money";

import { ChangeCardDialog } from "./change-card-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { SubscriptionStatusBadge, cardLabel } from "./status-badges";

export function SubscriptionsPage() {
  const subs = useSubscriptions();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Subscriptions" description="Plans you pay for on a schedule: next charges, trials, cards and cancellations." />
      {subs.isPending ? (
        <SubscriptionsSkeleton />
      ) : subs.isError ? (
        <ErrorState error={subs.error} onRetry={() => subs.refetch()} isRetrying={subs.isFetching} />
      ) : subs.data.length === 0 ? (
        <EmptyState
          icon={<RepeatIcon aria-hidden />}
          title="No subscriptions yet"
          description="Monthly and yearly plans you start show up here, with their next charge."
          action={
            <Link href="/" className={buttonVariants()}>
              Browse plans
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-4" aria-label="Your subscriptions">
          {sortSubscriptions(subs.data).map((s) => (
            <li key={s.id}>
              <SubscriptionCard subscription={s} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SubscriptionsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading subscriptions">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-40" />
      ))}
    </div>
  );
}

export function SubscriptionCard({ subscription: sub }: { subscription: AccountSubscription }) {
  const view = describeSubscription(sub);
  const cancel = useCancelSubscription();
  const resume = useResumeSubscription();
  const [cardOpen, setCardOpen] = useState(false);
  const titleId = `subscription-${sub.id}-title`;

  return (
    <Card role="article" aria-labelledby={titleId}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle id={titleId} className="text-lg">
            {sub.product_name}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            <Money cents={periodAmountCents(sub)} currency={sub.currency} /> / {formatInterval(sub.interval, sub.interval_count)}
            {sub.quantity > 1 ? ` · ${sub.quantity} seats` : null}
            {sub.has_discount ? " · discount applied" : null}
          </p>
        </div>
        <SubscriptionStatusBadge subscription={sub} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {view.needsAuthentication && sub.payment_action ? <AuthenticateBanner subscription={sub} onChangeCard={() => setCardOpen(true)} /> : null}
        {view.pastDue && !view.needsAuthentication ? (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>Your last payment failed</AlertTitle>
            <AlertDescription>
              <p>Update your card and we&apos;ll retry right away. If the retries fail too, the subscription ends.</p>
              <Button size="sm" className="mt-1" onClick={() => setCardOpen(true)}>
                Update card
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {view.trialEndsAt ? (
            <Detail label="Trial ends">
              <DateTime value={view.trialEndsAt} />
            </Detail>
          ) : null}
          {view.nextCharge ? (
            <Detail label={view.trialEndsAt ? "First charge" : "Next charge"}>
              <Money cents={view.nextCharge.amountCents} currency={view.nextCharge.currency} /> on <DateTime value={view.nextCharge.at} />
              <span className="block text-xs text-muted-foreground">Before tax</span>
            </Detail>
          ) : null}
          {view.endsAt ? (
            <Detail label="Access ends">
              <DateTime value={view.endsAt} />
            </Detail>
          ) : null}
          {!view.live && sub.ended_at ? (
            <Detail label="Ended">
              <DateTime value={sub.ended_at} />
            </Detail>
          ) : null}
          {view.live ? (
            <Detail label="Current period">
              <DateTime value={sub.current_period_start} /> – <DateTime value={sub.current_period_end} />
            </Detail>
          ) : null}
          {view.canChangeCard ? (
            <Detail label="Card">{sub.payment_method ? cardLabel(sub.payment_method) : <span className="text-muted-foreground">None</span>}</Detail>
          ) : null}
        </dl>

        {view.canCancel || view.canResume || view.canChangeCard ? (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {view.canChangeCard ? (
              <Button variant="outline" size="sm" onClick={() => setCardOpen(true)}>
                <CreditCardIcon aria-hidden />
                Change card
              </Button>
            ) : null}
            {view.canResume ? (
              <Button
                size="sm"
                disabled={resume.isPending}
                onClick={() =>
                  resume.mutate(sub.id, {
                    onSuccess: (s) => toast.success(`${s.product_name} will renew as usual.`),
                    onError: (e) => toast.error(errorMessage(e)),
                  })
                }
              >
                {resume.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                Resume subscription
              </Button>
            ) : null}
            {view.canCancel ? (
              <ConfirmDialog
                trigger={<Button variant="ghost" size="sm" className="text-destructive" />}
                triggerLabel="Cancel subscription"
                title={`Cancel ${sub.product_name}?`}
                description={
                  <>
                    You keep access until {formatDate(sub.current_period_end)} and won&apos;t be charged again. You can resume any time before
                    then.
                  </>
                }
                confirmLabel="Cancel at period end"
                destructive
                onConfirm={async () => {
                  const s = await cancel.mutateAsync(sub.id);
                  toast.success(`${s.product_name} ends on ${formatDate(s.current_period_end)}.`);
                }}
              />
            ) : null}
          </div>
        ) : null}
      </CardContent>
      <ChangeCardDialog subscription={sub} open={cardOpen} onOpenChange={setCardOpen} />
    </Card>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * A renewal needs 3-D Secure. With Stripe, "Authenticate payment" runs confirmCardPayment; the
 * webhook then completes the payment and the next read clears payment_action. The fake
 * provider has no Stripe.js, so demo mode can only switch cards.
 */
function AuthenticateBanner({ subscription, onChangeCard }: { subscription: AccountSubscription; onChangeCard: () => void }) {
  const action = subscription.payment_action!;
  const config = usePublicConfig();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const stripe = config.data?.payment_provider === "stripe";

  async function authenticate() {
    if (!config.data) return;
    setPending(true);
    try {
      await authenticatePayment(config.data, action.client_secret);
      toast.success("Payment confirmed. It can take a moment to show here.");
      // The webhook marks it paid; give it a moment, then refresh.
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: accountKeys.subscriptions }), 2000);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Alert variant="warning">
      <ShieldAlertIcon aria-hidden />
      <AlertTitle>Your bank needs you to confirm this payment</AlertTitle>
      <AlertDescription>
        <p>
          The renewal charge of <Money cents={action.amount_cents} currency={action.currency} /> (order {action.order_number}) is waiting for
          you to authenticate it.
          {config.data && !stripe ? " Card authentication isn't available in demo mode: switch to another card instead." : null}
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          {stripe ? (
            <Button size="sm" onClick={authenticate} disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
              Authenticate payment
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={onChangeCard}>
            Use another card
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
