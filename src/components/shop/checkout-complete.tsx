"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon, CircleXIcon, Loader2Icon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { asApiError } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import { clearAddressDraft } from "@/lib/shop/address";
import { clearAttempt } from "@/lib/shop/checkout-attempt";
import {
  ORDER_POLL_MAX_UPDATES,
  orderPhase,
  useAttemptForOrder,
  useOrderDetail,
  useOrderStatus,
  useOrderStatusUpdateCount,
} from "@/lib/shop/checkout";

import { Receipt } from "./receipt";

/** /checkout/complete?order=: poll the order, then the receipt, or the failure with a retry path. */
export function CheckoutComplete() {
  const number = useSearchParams().get("order");
  if (!number) {
    return (
      <EmptyState
        icon={<SearchXIcon aria-hidden />}
        title="No order to show"
        description="This page shows an order right after checkout. Your past orders are in your account."
        action={
          <Link href="/account/orders" className={buttonVariants()}>
            View your orders
          </Link>
        }
      />
    );
  }
  return <OrderOutcome number={number} />;
}

function OrderOutcome({ number }: { number: string }) {
  const status = useOrderStatus(number);
  const queryClient = useQueryClient();
  const phase = status.data ? orderPhase(status.data.status) : null;
  const updates = useOrderStatusUpdateCount(number);

  // The attempt is over once the order is paid: the next checkout gets a fresh Idempotency-Key.
  useEffect(() => {
    if (phase !== "paid") return;
    clearAttempt();
    clearAddressDraft();
    void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
  }, [phase, queryClient]);

  if (status.isPending) return <Processing number={number} />;
  if (status.isError) {
    const error = asApiError(status.error);
    if (error.isNotFound) {
      return (
        <EmptyState
          icon={<SearchXIcon aria-hidden />}
          title="Order not found"
          description={`We couldn't find order ${number} on your account.`}
          action={
            <Link href="/account/orders" className={buttonVariants()}>
              View your orders
            </Link>
          }
        />
      );
    }
    return <ErrorState title="We couldn't check your order" error={status.error} onRetry={() => status.refetch()} isRetrying={status.isFetching} />;
  }

  if (phase === "processing") {
    const gaveUp = updates >= ORDER_POLL_MAX_UPDATES;
    return <Processing number={number} stalled={gaveUp} onCheckAgain={() => status.refetch()} checking={status.isFetching} />;
  }
  if (phase === "failed") return <Failed number={number} canceled={status.data.status === "canceled"} />;
  return <Paid number={number} totalCents={status.data.total_cents} currency={status.data.currency} />;
}

function Processing({
  number,
  stalled = false,
  onCheckAgain,
  checking = false,
}: {
  number: string;
  stalled?: boolean;
  onCheckAgain?: () => void;
  checking?: boolean;
}) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 rounded-xl border px-6 py-14 text-center">
      <Loader2Icon className="size-8 animate-spin text-muted-foreground" aria-hidden />
      <div className="flex max-w-md flex-col gap-1">
        <h2 className="text-lg font-semibold">{stalled ? "Still confirming your payment" : "Confirming your payment…"}</h2>
        <p className="text-sm text-muted-foreground">
          {stalled
            ? `This is taking longer than usual. Order ${number} will update by itself in your account, and we'll email your receipt as soon as it's paid.`
            : `Order ${number}. This usually takes a few seconds; keep this page open.`}
        </p>
      </div>
      {stalled && onCheckAgain ? (
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={onCheckAgain} disabled={checking}>
            Check again
          </Button>
          <Link href={`/account/orders/${encodeURIComponent(number)}`} className={buttonVariants({ variant: "ghost" })}>
            View in your account
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function Failed({ number, canceled }: { number: string; canceled: boolean }) {
  const detail = useOrderDetail(number, canceled ? "canceled" : "failed");
  // Retrying needs this tab's stored attempt (key + address).
  const attempt = useAttemptForOrder(number);
  const canRetry = !canceled && !!attempt;
  const lastPayment = detail.data?.payments.at(-1);
  const reason = lastPayment?.failure_message;
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-destructive/20 bg-destructive/5 px-6 py-14 text-center">
      <CircleXIcon className="size-10 text-destructive" aria-hidden />
      <div className="flex max-w-md flex-col gap-1">
        <h2 className="text-lg font-semibold">{canceled ? "This order was canceled" : "Your payment didn't go through"}</h2>
        <p className="text-sm text-muted-foreground">
          {canceled
            ? `Order ${number} expired before it was paid. Nothing was charged.`
            : `Nothing was charged for order ${number}.${reason ? ` ${reason}.` : ""} You can try again with another card.`}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {canRetry ? (
          <Link href={`/checkout?retry=${encodeURIComponent(number)}`} className={buttonVariants()}>
            Try the payment again
          </Link>
        ) : (
          <Link href="/cart" className={buttonVariants()}>
            Back to your cart
          </Link>
        )}
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Keep shopping
        </Link>
      </div>
    </div>
  );
}

function Paid({ number, totalCents, currency }: { number: string; totalCents: number; currency: string }) {
  const detail = useOrderDetail(number, "paid");
  return (
    <div className="flex flex-col gap-8">
      <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-5">
        <CircleCheckIcon className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Thank you, your order is confirmed</h2>
          <p className="text-sm text-muted-foreground">
            Order <span className="font-mono text-foreground">{number}</span> ·{" "}
            <Money cents={totalCents} currency={currency} /> paid. A receipt is on its way to your inbox.
          </p>
        </div>
      </div>
      <section aria-labelledby="receipt" className="flex flex-col gap-4">
        <h2 id="receipt" className="text-xl font-semibold">
          Receipt
        </h2>
        {detail.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading the receipt">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
        ) : detail.isError ? (
          <ErrorState title="The receipt didn't load" error={detail.error} onRetry={() => detail.refetch()} isRetrying={detail.isFetching} />
        ) : (
          <Receipt order={detail.data} />
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <Link href={`/account/orders/${encodeURIComponent(number)}`} className={buttonVariants({ variant: "outline" })}>
          View in your account
        </Link>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
