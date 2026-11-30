"use client";

import type { StripeElements } from "@stripe/stripe-js";
import { Loader2Icon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { createSetupIntent, usePublicConfig, useSavePaymentMethod } from "@/lib/account/hooks";
import type { PublicConfig } from "@/lib/account/pending-api";
import { getStripe, stripeError } from "@/lib/account/stripe";
import { TEST_CARDS, testCardProviderId, type TestCardId } from "@/lib/account/test-cards";
import { useMe } from "@/lib/auth";
import { newIdempotencyKey } from "@/lib/api";
import { ApiError, errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";


/**
 * Add a card: POST /account/payment-methods/setup-intent, confirm it in the browser, then
 * POST /account/payment-methods with the confirmed payment method. With Stripe that is the
 * Payment Element + confirmSetup; with the fake provider (demo mode) the visitor picks a test
 * card instead. Card data never reaches our servers.
 */
export function AddCardButton({ label = "Add card" }: { label?: string }) {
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
              <TestCardForm onDone={() => setOpen(false)} />
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function TestCardForm({ onDone }: { onDone: () => void }) {
  const save = useSavePaymentMethod();
  const { user } = useMe();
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
      await save.mutateAsync(testCardProviderId(card, user?.id));
      toast.success("Card added.");
      onDone();
    } catch (e) {
      setError(errorMessage(e));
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

function StripeCardForm({ config, onDone }: { config: PublicConfig; onDone: () => void }) {
  const save = useSavePaymentMethod();
  const mountRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const [key] = useState(newIdempotencyKey);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let canceled = false;
    let unmount: (() => void) | undefined;
    (async () => {
      try {
        const [stripe, intent] = await Promise.all([getStripe(config), createSetupIntent(key)]);
        if (canceled) return;
        if (!stripe) throw stripeUnavailable();
        const elements = stripe.elements({ clientSecret: intent.client_secret });
        const payment = elements.create("payment");
        payment.on("ready", () => setReady(true));
        if (mountRef.current) payment.mount(mountRef.current);
        elementsRef.current = elements;
        unmount = () => payment.destroy();
      } catch (e) {
        if (!canceled) setLoadError(errorMessage(e));
      }
    })();
    return () => {
      canceled = true;
      unmount?.();
    };
  }, [config, key]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const elements = elementsRef.current;
    if (!elements) return;
    setError(null);
    setPending(true);
    try {
      const stripe = await getStripe(config);
      if (!stripe) throw stripeUnavailable();
      const result = await stripe.confirmSetup({ elements, redirect: "if_required" });
      if (result.error) throw stripeError(result.error);
      const pm = result.setupIntent.payment_method;
      const id = typeof pm === "string" ? pm : pm?.id;
      if (!id) throw new ApiError({ code: "stripe_no_card", message: "Stripe didn't return a card. Try again" }, 0);
      await save.mutateAsync(id);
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
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={!ready || pending} aria-busy={pending || undefined}>
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Save card
        </Button>
      </DialogFooter>
    </form>
  );
}
