"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleXIcon, Loader2Icon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWatch } from "react-hook-form";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Form, FormRootError, SubmitButton, useZodForm } from "@/components/ui/form";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { track } from "@/lib/analytics";
import { useCart } from "@/lib/cart";
import { ApiError, asApiError, errorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import {
  ADDRESS_FIELD_MAP,
  addressSchema,
  canQuote,
  EMPTY_ADDRESS,
  loadAddressDraft,
  saveAddressDraft,
  type AddressFormValues,
} from "@/lib/shop/address";
import { cartBlocker, cartHasTrial, lineBillingNote } from "@/lib/shop/cart-display";
import {
  attemptFingerprint,
  attemptKey,
  clearAttempt,
  NEW_ATTEMPT_CODES,
  pendingAttemptOrder,
  rememberAttemptOrder,
} from "@/lib/shop/checkout-attempt";
import {
  normaliseAddress,
  orderPhase,
  useAttemptForOrder,
  useCheckoutQuote,
  useCreateCheckout,
  useDebouncedValue,
  useStoredOrderStatus,
} from "@/lib/shop/checkout";
import type { CartOut, CheckoutOut } from "@/lib/shop/types";
import { useHydrated } from "@/lib/shop/use-hydrated";

import { AddressFields } from "./address-fields";
import { OrderSummaryRows } from "./order-summary";
import { PaymentStep } from "./payment-step";

const QUOTE_DEBOUNCE_MS = 500;

export function completeHref(orderNumber: string): string {
  return `/checkout/complete?order=${encodeURIComponent(orderNumber)}`;
}

/**
 * /checkout: billing address (tax quoted live, debounced) -> POST /checkout with the attempt's
 * Idempotency-Key -> pay. /checkout?retry=<order> resumes the payment of an order this tab
 * created (after a decline) by replaying the same request.
 */
export function CheckoutView() {
  const retry = useSearchParams().get("retry");
  if (retry) return <RetryPayment orderNumber={retry} />;
  return <NewCheckout />;
}

function NewCheckout() {
  const cart = useCart();
  const hydrated = useHydrated();
  // Once the order exists the cart is converted (and refetches empty): keep the snapshot.
  const [placed, setPlaced] = useState<{ checkout: CheckoutOut; cart: CartOut } | null>(null);

  if (placed) return <CheckoutLayout cart={placed.cart} checkout={placed.checkout} />;
  if (!hydrated || cart.isPending) return <CheckoutSkeleton />;
  if (cart.isError) {
    return <ErrorState title="Your cart didn't load" error={cart.error} onRetry={() => cart.refetch()} isRetrying={cart.isFetching} />;
  }
  if (!cart.data.items.length) {
    // The cart is converted once POST /checkout succeeds: after a reload (or a decline and a
    // visit elsewhere) the order this tab created is still waiting to be paid.
    const pendingOrder = pendingAttemptOrder();
    if (pendingOrder) return <StoredOrderPrompt orderNumber={pendingOrder} />;
    return <EmptyCart />;
  }
  return <CheckoutLayout cart={cart.data} checkout={null} onPlaced={(checkout, snapshot) => setPlaced({ checkout, cart: snapshot })} />;
}

function EmptyCart() {
  return (
    <EmptyState
      icon={<ShoppingCartIcon aria-hidden />}
      title="Your cart is empty"
      description="Add something to your cart before checking out."
      action={
        <Link href="/" className={buttonVariants()}>
          Browse products
        </Link>
      }
    />
  );
}

/**
 * The cart is empty, but this tab created an order that it hasn't seen paid. Ask the API what
 * became of it: still waiting for payment, or declined (the payment can be tried again). An order
 * that is paid or canceled has nothing to resume: the attempt ends and the cart is just empty.
 */
function StoredOrderPrompt({ orderNumber }: { orderNumber: string }) {
  const status = useStoredOrderStatus(orderNumber);
  const phase = status.data ? orderPhase(status.data.status) : null;
  const finished = phase === "paid" || status.data?.status === "canceled";
  useEffect(() => {
    if (finished) clearAttempt();
  }, [finished]);

  if (status.isPending) return <CheckoutSkeleton />;
  if (finished) return <EmptyCart />;
  const retryHref = `/checkout?retry=${encodeURIComponent(orderNumber)}`;
  const browse = (
    <Link href="/" className={buttonVariants({ variant: "outline" })}>
      Browse products
    </Link>
  );
  if (phase === "failed") {
    return (
      <EmptyState
        icon={<CircleXIcon aria-hidden />}
        title={`The payment for order ${orderNumber} didn't go through`}
        description="Nothing was charged. You can try the payment again with another card, or start again by adding products to your cart."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={retryHref} className={buttonVariants()}>
              Try the payment for order {orderNumber} again
            </Link>
            {browse}
          </div>
        }
      />
    );
  }
  // Pending, or the status didn't load (the retry page reports its own errors).
  return (
    <EmptyState
      icon={<ShoppingCartIcon aria-hidden />}
      title={status.isError ? `Order ${orderNumber} hasn't been paid` : `Order ${orderNumber} is waiting for payment`}
      description="Your cart was turned into this order when you continued to payment. You can finish paying for it, or start again by adding products to your cart."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={retryHref} className={buttonVariants()}>
            Resume payment for order {orderNumber}
          </Link>
          {browse}
        </div>
      }
    />
  );
}

function CheckoutLayout({
  cart,
  checkout,
  onPlaced,
}: {
  cart: CartOut;
  checkout: CheckoutOut | null;
  onPlaced?: (checkout: CheckoutOut, cart: CartOut) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Start from the address typed earlier in this tab (after a reload, or coming back from the
  // cart). This component only mounts after hydration (NewCheckout shows a skeleton until then),
  // so reading sessionStorage here can't cause a hydration mismatch. Reading it up front, rather
  // than form.reset() in an effect, means the draft-saving effect below never sees an empty form
  // first (under StrictMode's double effects that would overwrite the draft with blanks).
  const [initialAddress] = useState(() => loadAddressDraft() ?? EMPTY_ADDRESS);
  const form = useZodForm(addressSchema, { defaultValues: initialAddress });
  const create = useCreateCheckout();

  const values = useWatch({ control: form.control }) as AddressFormValues;
  const address = useMemo(() => normaliseAddress({ ...EMPTY_ADDRESS, ...values }), [values]);
  const debounced = useDebouncedValue(address, QUOTE_DEBOUNCE_MS);
  useEffect(() => saveAddressDraft(debounced), [debounced]);

  const cartVersion = useMemo(
    () => `${cart.items.map((i) => `${i.price_id}x${i.quantity}`).join(",")}#${cart.discount_code ?? ""}`,
    [cart],
  );
  const quotable = !checkout && canQuote(debounced);
  const quote = useCheckoutQuote(debounced, cartVersion, quotable);
  const typing = JSON.stringify(address) !== JSON.stringify(debounced);

  // An address problem in the quote (a field the API names) goes on that input.
  const quoteError = quote.isError ? asApiError(quote.error) : null;
  useEffect(() => {
    const field = quoteError?.field ? ADDRESS_FIELD_MAP[quoteError.field] : undefined;
    if (field && quoteError) form.setError(field, { type: "server", message: quoteError.message });
  }, [quoteError, form]);

  // checkout_started: once per visit to the page with a non-empty cart.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || checkout || !cart.items.length) return;
    started.current = true;
    track("checkout_started", {
      item_count: cart.item_count,
      subtotal_cents: cart.subtotal_cents,
      total_cents: cart.total_cents,
      currency: cart.currency,
      has_trial: cartHasTrial(cart),
      discount_code: cart.discount_code,
    });
  }, [cart, checkout]);

  async function onSubmit(raw: AddressFormValues) {
    const billing = normaliseAddress(raw);
    const idempotencyKey = attemptKey(attemptFingerprint(cart, billing));
    try {
      const result = await create.mutateAsync({ address: billing, idempotencyKey });
      // The cart was converted into the order: the header badge should drop to zero.
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      if (result.mode === "none" || result.status === "paid") {
        clearAttempt();
        router.push(completeHref(result.order_number));
        return;
      }
      rememberAttemptOrder(idempotencyKey, result.order_number, billing);
      onPlaced?.(result, cart);
    } catch (error) {
      const apiError = asApiError(error);
      if (NEW_ATTEMPT_CODES.has(apiError.code)) {
        clearAttempt();
        throw new ApiError(
          { code: apiError.code, message: `${apiError.message}. Press "Continue to payment" again to start a new checkout.` },
          apiError.status,
          apiError.requestId,
        );
      }
      throw apiError;
    }
  }

  const blocker = checkout ? null : cartBlocker(cart);
  const hasTrial = cartHasTrial(cart);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
      <div className="flex flex-col gap-8">
        <section aria-labelledby="billing" className="flex flex-col gap-4">
          <h2 id="billing" className="text-lg font-semibold">
            1. Billing address
          </h2>
          <Form form={form} onSubmit={onSubmit} apiErrors={{ fieldMap: ADDRESS_FIELD_MAP }} aria-labelledby="billing">
            <FormRootError />
            <AddressFields country={address.country} disabled={!!checkout} />
            {!checkout ? (
              <>
                {blocker ? (
                  <p role="status" className="text-sm text-destructive">
                    {blocker}{" "}
                    <Link href="/cart" className="font-medium underline">
                      Go to your cart
                    </Link>
                  </p>
                ) : null}
                <SubmitButton size="lg" className="h-11 text-base" pendingLabel="Creating your order…" disabled={!!blocker}>
                  Continue to payment
                </SubmitButton>
              </>
            ) : null}
          </Form>
        </section>

        <section aria-labelledby="payment" className="flex flex-col gap-4">
          <h2 id="payment" className={checkout ? "text-lg font-semibold" : "text-lg font-semibold text-muted-foreground"}>
            2. Payment
          </h2>
          {checkout ? (
            <PaymentStep checkout={checkout} onDone={() => router.push(completeHref(checkout.order_number))} />
          ) : (
            <p className="text-sm text-muted-foreground">Enter your billing address, then continue to payment.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="checkout-summary" className="h-fit lg:sticky lg:top-20">
        <Card>
          <CardHeader>
            <CardTitle id="checkout-summary">Order summary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <CartLinesSummary cart={cart} />
            {checkout ? (
              <CheckoutTotals checkout={checkout} quote={quote.data} hasTrial={hasTrial} cart={cart} />
            ) : (
              <QuoteTotals cart={cart} quote={quote} quotable={quotable} typing={typing} hasTrial={hasTrial} />
            )}
            {quoteError && !quoteError.field && !checkout ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(quoteError)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function CartLinesSummary({ cart }: { cart: CartOut }) {
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {cart.items
        .filter((item) => item.available)
        .map((item) => {
          const note = lineBillingNote(item, cart.currency);
          return (
            <li key={item.id} className="flex justify-between gap-4">
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">
                  {item.product_name}
                  {item.quantity > 1 ? <span className="text-muted-foreground"> × {item.quantity}</span> : null}
                </span>
                {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
              </span>
              <Money cents={item.line_total_cents} currency={cart.currency} />
            </li>
          );
        })}
    </ul>
  );
}

function QuoteTotals({
  cart,
  quote,
  quotable,
  typing,
  hasTrial,
}: {
  cart: CartOut;
  quote: ReturnType<typeof useCheckoutQuote>;
  quotable: boolean;
  typing: boolean;
  hasTrial: boolean;
}) {
  const data = quotable ? quote.data : undefined;
  const updating = quotable && (typing || quote.isFetching);
  return (
    <div className="flex flex-col gap-2" aria-live="polite" aria-busy={updating || undefined}>
      {data ? (
        <OrderSummaryRows
          totals={data}
          currency={data.currency}
          hasTrial={hasTrial}
          taxLabel={data.tax_jurisdiction ? `Tax (${data.tax_jurisdiction})` : "Tax"}
          className={updating ? "opacity-60 transition-opacity" : undefined}
        />
      ) : (
        <OrderSummaryRows totals={cart} currency={cart.currency} hasTrial={hasTrial} />
      )}
      <p className="flex min-h-4 items-center gap-2 text-xs text-muted-foreground">
        {updating ? (
          <>
            <Loader2Icon className="size-3 animate-spin" aria-hidden /> Calculating tax…
          </>
        ) : !data ? (
          "Tax is added once you enter your billing address."
        ) : null}
      </p>
    </div>
  );
}

/** After the order is created: the quote's breakdown, and what the order actually charges today. */
function CheckoutTotals({
  checkout,
  quote,
  hasTrial,
  cart,
}: {
  checkout: CheckoutOut;
  quote: ReturnType<typeof useCheckoutQuote>["data"];
  hasTrial: boolean;
  cart: CartOut;
}) {
  return (
    <div className="flex flex-col gap-2">
      {quote && quote.total_cents === checkout.total_cents ? (
        <OrderSummaryRows
          totals={quote}
          currency={quote.currency}
          hasTrial={hasTrial}
          taxLabel={quote.tax_jurisdiction ? `Tax (${quote.tax_jurisdiction})` : "Tax"}
        />
      ) : (
        <div className="flex items-baseline justify-between border-t pt-3 text-base font-semibold">
          <span>{hasTrial ? "Total due today" : "Total"}</span>
          <Money cents={checkout.total_cents} currency={checkout.currency} />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Order <span className="font-mono">{checkout.order_number}</span>
        {cart.discount_code ? ` · code ${cart.discount_code}` : ""}
      </p>
    </div>
  );
}

/** /checkout?retry=<order>: replay the stored request to get the same order's payment back. */
function RetryPayment({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const create = useCreateCheckout();
  const { mutate } = create;
  // undefined until hydrated (sessionStorage), then this tab's attempt for the order or null.
  const attempt = useAttemptForOrder(orderNumber);
  const requested = useRef(false);
  useEffect(() => {
    if (!attempt || requested.current) return;
    requested.current = true;
    mutate({ address: attempt.address, idempotencyKey: attempt.key });
  }, [attempt, mutate]);

  const paid = create.data?.status === "paid";
  useEffect(() => {
    if (paid && create.data) router.replace(completeHref(create.data.order_number));
  }, [paid, create.data, router]);

  if (attempt === null) {
    return (
      <EmptyState
        title="This payment can't be resumed here"
        description={`Order ${orderNumber} was started in another tab or browser session. Add the items to your cart again to check out.`}
        action={
          <Link href="/cart" className={buttonVariants()}>
            Go to your cart
          </Link>
        }
      />
    );
  }
  if (attempt === undefined || create.isPending || create.isIdle || paid) return <CheckoutSkeleton />;
  if (create.isError) {
    const apiError = asApiError(create.error);
    return (
      <ErrorState
        title="Your payment couldn't be resumed"
        error={create.error}
        onRetry={
          apiError.isClientError ? undefined : () => create.mutate({ address: attempt.address, idempotencyKey: attempt.key })
        }
      />
    );
  }
  const checkout = create.data;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Try the payment for order <span className="font-mono text-foreground">{checkout.order_number}</span> again (
        <Money cents={checkout.total_cents} currency={checkout.currency} /> due today).
      </p>
      <PaymentStep checkout={checkout} onDone={() => router.push(completeHref(checkout.order_number))} />
      <Link href={completeHref(checkout.order_number)} className="self-start text-sm font-medium underline-offset-4 hover:underline">
        Back to the order status
      </Link>
    </div>
  );
}

export function CheckoutSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]" aria-busy="true" aria-label="Loading checkout">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
        <Skeleton className="h-11" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
