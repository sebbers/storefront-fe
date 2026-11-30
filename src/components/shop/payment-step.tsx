"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { usePublicConfig } from "@/lib/shop/checkout";
import type { CheckoutOut } from "@/lib/shop/types";

import { FakePaymentPanel } from "./fake-payment-panel";
import { StripePayment } from "./stripe-payment";

/**
 * Pay for a created order. GET /config/public says which provider runs: "stripe" renders the
 * Payment Element with the order's client_secret, "fake" the demo panel. `onDone` navigates to
 * the completion page (Stripe redirects there itself via return_url).
 */
export function PaymentStep({ checkout, onDone }: { checkout: CheckoutOut; onDone: () => void }) {
  const config = usePublicConfig();

  if (config.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading payment options">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-11" />
      </div>
    );
  }
  if (config.isError) {
    return (
      <ErrorState
        title="Payment options didn't load"
        error={config.error}
        onRetry={() => config.refetch()}
        isRetrying={config.isFetching}
      />
    );
  }

  if (config.data.payment_provider === "fake") return <FakePaymentPanel checkout={checkout} onDone={onDone} />;

  const { stripe_publishable_key: key } = config.data;
  if (!key || !checkout.client_secret) {
    return (
      <ErrorState
        title="Card payments aren't available right now"
        description="The payment provider isn't configured. Try again later, or contact support with your order number."
      />
    );
  }
  const returnUrl = `${window.location.origin}/checkout/complete?order=${encodeURIComponent(checkout.order_number)}`;
  return <StripePayment publishableKey={key} checkout={{ ...checkout, client_secret: checkout.client_secret }} returnUrl={returnUrl} />;
}
