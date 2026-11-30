"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Loader2Icon, LockIcon } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { CheckoutOut } from "@/lib/shop/types";

/** One Stripe.js load per publishable key for the life of the page. */
const stripePromises = new Map<string, Promise<Stripe | null>>();
function stripeFor(publishableKey: string): Promise<Stripe | null> {
  let promise = stripePromises.get(publishableKey);
  if (!promise) {
    promise = loadStripe(publishableKey);
    stripePromises.set(publishableKey, promise);
  }
  return promise;
}

/**
 * The Stripe Payment Element for a checkout. mode "payment" confirms the PaymentIntent
 * (confirmPayment); mode "setup" (a free trial: nothing charged today) confirms the SetupIntent
 * (confirmSetup). Stripe redirects to `returnUrl` (the completion page, which polls the order);
 * cards that need no redirect go there too.
 */
export function StripePayment({
  publishableKey,
  checkout,
  returnUrl,
}: {
  publishableKey: string;
  checkout: CheckoutOut & { client_secret: string };
  returnUrl: string;
}) {
  return (
    <Elements
      stripe={stripeFor(publishableKey)}
      options={{ clientSecret: checkout.client_secret, appearance: { theme: "stripe", variables: { borderRadius: "8px" } } }}
    >
      <StripeConfirmForm checkout={checkout} returnUrl={returnUrl} />
    </Elements>
  );
}

function StripeConfirmForm({ checkout, returnUrl }: { checkout: CheckoutOut; returnUrl: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const setup = checkout.mode === "setup";

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = setup
      ? await stripe.confirmSetup({ elements, confirmParams: { return_url: returnUrl } })
      : await stripe.confirmPayment({ elements, confirmParams: { return_url: returnUrl } });
    // Only reached when Stripe could not redirect: a declined card, a validation error, a network failure.
    if (result.error) {
      setError(result.error.message ?? "Your payment couldn't be completed. Try another card.");
    }
    setSubmitting(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-label="Payment details">
      <PaymentElement onReady={() => setReady(true)} options={{ layout: "tabs" }} />
      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="text-destructive">{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size="lg" className="h-11 text-base" disabled={!stripe || !elements || !ready || submitting} aria-busy={submitting || undefined}>
        {submitting ? <Loader2Icon className="animate-spin" aria-hidden /> : <LockIcon aria-hidden />}
        {submitting
          ? "Processing…"
          : setup
            ? "Start free trial"
            : `Pay ${formatMoney(checkout.total_cents, checkout.currency)}`}
      </Button>
      {setup ? (
        <p className="text-xs text-muted-foreground">Nothing is charged today. Your card is saved for when the trial ends.</p>
      ) : null}
    </form>
  );
}
