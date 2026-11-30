"use client";

import type { StripeElements, StripePaymentElement } from "@stripe/stripe-js";
import { Loader2Icon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { createSetupIntent, usePublicConfig, useSavePaymentMethod } from "@/lib/account/hooks";
import type { PublicConfig } from "@/lib/account/types";
import { getStripe, stripeError } from "@/lib/account/stripe";
import { isSharedTestCard, SHARED_TEST_CARD_TAKEN, TEST_CARDS, testCardProviderId, type TestCardId } from "@/lib/account/test-cards";
import { newIdempotencyKey } from "@/lib/api";
import { ApiError, asApiError, errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";


/**
 * Add a card: POST /account/payment-methods/setup-intent, confirm it in the browser, then
 * POST /account/payment-methods with the confirmed payment method. With Stripe that is the
 * Payment Element + confirmSetup; with the fake provider (demo mode) the visitor picks a test
 * card instead. Card data never reaches our servers.
 */
export function AddCardButton({ label = "Add card", userId }: { label?: string; userId: number }) {
  const config = usePublicConfig();
  const [open, setOpen] = useState(false);
  const demo = config.data?.payment_provider === "fake";
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={config.isPending}>
        <PlusIcon aria-hidden />
        {demo ? "Add test card" : label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{demo ? "Add a test card" : "Add a card"}</DialogTitle>
            <DialogDescription>
              {demo
                ? "Demo mode: no real card is charged. Pick how the card should behave."
                : "Your card details go straight to Stripe; Tillset never sees them."}
            </DialogDescription>
          </DialogHeader>
          {config.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Adding a card isn&apos;t available right now ({errorMessage(config.error)}). Try again later.
            </p>
          ) : config.data ? (
            config.data.payment_provider === "stripe" ? (
              <StripeCardForm config={config.data} onDone={() => setOpen(false)} />
            ) : (
              <TestCardForm userId={userId} onDone={() => setOpen(false)} />
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * `userId` comes from the server's copy of the user (AccountPage), so it is known on the first
 * render: the working Visa is saved per account (see testCardProviderId).
 */
function TestCardForm({ userId, onDone }: { userId: number; onDone: () => void }) {
  const save = useSavePaymentMethod();
  const [card, setCard] = useState<TestCardId>(TEST_CARDS[0].id);
  const [error, setError] = useState<string | null>(null);
  // One key per dialog: a double click or a retry reuses the same SetupIntent.
  const [key] = useState(newIdempotencyKey);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      // The fake provider attaches the next card to the customer of the newest SetupIntent,
      // as Stripe does when the browser confirms one.
      await createSetupIntent(key);
      await save.mutateAsync(testCardProviderId(card, userId));
      toast.success("Card added.");
      onDone();
    } catch (e) {
      const err = asApiError(e);
      setError(err.code === "payment_method_taken" && isSharedTestCard(card) ? SHARED_TEST_CARD_TAKEN : err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Test card</legend>
        {TEST_CARDS.map((c) => (
          <label
            key={c.id}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              card === c.id && "border-primary bg-muted/50",
            )}
          >
            <input type="radio" name="test-card" value={c.id} checked={card === c.id} onChange={() => setCard(c.id)} className="size-4 accent-primary" />
            <span className="flex-1 font-medium">{c.label}</span>
            <span className="text-muted-foreground">{c.hint}</span>
          </label>
        ))}
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Add test card
        </Button>
      </DialogFooter>
    </form>
  );
}

function stripeUnavailable(): ApiError {
  return new ApiError({ code: "stripe_unavailable", message: "The card form couldn't load. Check your connection and try again" }, 0);
}

/**
 * The Payment Element in deferred-intent mode, limited to cards: the API only saves cards
 * (not_a_card otherwise), and the SetupIntent it creates has automatic_payment_methods on, which
 * would also offer bank debits and redirect-based methods. Card 3-D Secure runs in a modal, so
 * nothing redirects; return_url is only there because Stripe.js requires one for any method
 * that might.
 *
 * Once confirmSetup succeeds the card exists in Stripe, and the SetupIntent can't be confirmed
 * again (setup_intent_unexpected_state). The confirmed id is kept, so when saving it to the API
 * fails (network, 5xx) the next "Save card" only retries the save.
 */
function StripeCardForm({ config, onDone }: { config: PublicConfig; onDone: () => void }) {
  const save = useSavePaymentMethod();
  const mountRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const paymentRef = useRef<StripePaymentElement | null>(null);
  const confirmedPmRef = useRef<string | null>(null);
  const [key] = useState(newIdempotencyKey);
  const [ready, setReady] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let canceled = false;
    let unmount: (() => void) | undefined;
    (async () => {
      try {
        const stripe = await getStripe(config);
        if (canceled) return;
        if (!stripe) throw stripeUnavailable();
        const elements = stripe.elements({ mode: "setup", setupFutureUsage: "off_session", allowedPaymentMethodTypes: ["card"] });
        const payment = elements.create("payment");
        payment.on("ready", () => setReady(true));
        if (mountRef.current) payment.mount(mountRef.current);
        elementsRef.current = elements;
        paymentRef.current = payment;
        unmount = () => payment.destroy();
      } catch (e) {
        if (!canceled) setLoadError(errorMessage(e));
      }
    })();
    return () => {
      canceled = true;
      unmount?.();
    };
  }, [config]);

  /** Validate the card, create (or reuse, same key) the SetupIntent, confirm it: the pm id. */
  async function confirmCard(elements: StripeElements): Promise<string> {
    const stripe = await getStripe(config);
    if (!stripe) throw stripeUnavailable();
    const submitted = await elements.submit();
    if (submitted.error) throw stripeError(submitted.error);
    const intent = await createSetupIntent(key);
    const result = await stripe.confirmSetup({
      elements,
      clientSecret: intent.client_secret,
      confirmParams: { return_url: `${window.location.origin}/account/payment-methods` },
      redirect: "if_required",
    });
    if (result.error) throw stripeError(result.error);
    const pm = result.setupIntent.payment_method;
    const id = typeof pm === "string" ? pm : pm?.id;
    if (result.setupIntent.status !== "succeeded" || !id) {
      throw new ApiError({ code: "stripe_no_card", message: "Your card couldn't be confirmed. Try again or use another card" }, 0);
    }
    return id;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const elements = elementsRef.current;
    if (!elements && !confirmedPmRef.current) return;
    setError(null);
    setPending(true);
    try {
      if (!confirmedPmRef.current) {
        confirmedPmRef.current = await confirmCard(elements!);
        // The card now exists in Stripe and only the save is retried: editing the fields would
        // change nothing, so lock them.
        paymentRef.current?.update({ readOnly: true });
        setConfirmed(true);
      }
      await save.mutateAsync(confirmedPmRef.current);
      toast.success("Card added.");
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {loadError}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!ready ? <Skeleton className="h-36" aria-label="Loading the card form" /> : null}
      <div ref={mountRef} className={cn(!ready && "hidden")} />
      {confirmed ? (
        <p className="text-sm text-muted-foreground">Stripe confirmed your card. Saving it to your account is all that&apos;s left.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={(!ready && !confirmed) || pending} aria-busy={pending || undefined}>
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {confirmed && error ? "Try saving again" : "Save card"}
        </Button>
      </DialogFooter>
    </form>
  );
}
