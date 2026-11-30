"use client";

import { FlaskConicalIcon, Loader2Icon } from "lucide-react";
import { useMutation } from "@tanstack/react-query";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage, unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import type { CheckoutOut } from "@/lib/shop/types";

/**
 * Demo mode (payment_provider "fake"): no card form. "Pay successfully" and "Decline" call the
 * API's dev-only endpoints, which run the same webhook path a real Stripe payment would. A free
 * trial (mode "setup") only has "Pay successfully" (setup-succeed): there is no payment to decline.
 */
type FakePaymentAction = "succeed" | "fail" | "setup-succeed";

/** POST /api/v1/dev/fake-payments/{order_number}/{action}: demo mode only (fake provider, not prod). */
async function simulateFakePayment(orderNumber: string, action: FakePaymentAction) {
  const params = { params: { path: { order_number: orderNumber } } };
  switch (action) {
    case "succeed":
      return unwrap(await api.POST("/api/v1/dev/fake-payments/{order_number}/succeed", params));
    case "fail":
      return unwrap(await api.POST("/api/v1/dev/fake-payments/{order_number}/fail", params));
    case "setup-succeed":
      return unwrap(await api.POST("/api/v1/dev/fake-payments/{order_number}/setup-succeed", params));
  }
}

export function FakePaymentPanel({ checkout, onDone }: { checkout: CheckoutOut; onDone: () => void }) {
  const setup = checkout.mode === "setup";
  const simulate = useMutation({
    mutationFn: (action: FakePaymentAction) => simulateFakePayment(checkout.order_number, action),
    onSuccess: onDone,
  });
  const pending = simulate.isPending ? simulate.variables : null;
  return (
    <section
      aria-labelledby="demo-payment"
      className="flex flex-col gap-4 rounded-xl border-2 border-dashed border-warning/60 bg-warning/5 p-5"
    >
      <div className="flex items-start gap-3">
        <FlaskConicalIcon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
        <div className="flex flex-col gap-1">
          <h3 id="demo-payment" className="font-semibold">
            Test payment (demo mode)
          </h3>
          <p className="text-sm text-muted-foreground">
            This store runs without a real payment provider. No card is needed and nothing is charged. Choose how the{" "}
            {setup ? "card check for your free trial" : `payment of ${formatMoney(checkout.total_cents, checkout.currency)}`} should go.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          size="lg"
          className="h-10 flex-1"
          onClick={() => simulate.mutate(setup ? "setup-succeed" : "succeed")}
          disabled={simulate.isPending || simulate.isSuccess}
        >
          {pending === "succeed" || pending === "setup-succeed" ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Pay successfully
        </Button>
        {/* A trial (setup mode) has no PaymentIntent to fail: the API only offers setup-succeed. */}
        {setup ? null : (
          <Button
            size="lg"
            variant="outline"
            className="h-10 flex-1"
            onClick={() => simulate.mutate("fail")}
            disabled={simulate.isPending || simulate.isSuccess}
          >
            {pending === "fail" ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
            Decline
          </Button>
        )}
      </div>
      {simulate.isError ? (
        <Alert variant="destructive">
          <AlertTitle>The test payment didn&apos;t go through</AlertTitle>
          <AlertDescription>{errorMessage(simulate.error)}</AlertDescription>
        </Alert>
      ) : null}
    </section>
  );
}
