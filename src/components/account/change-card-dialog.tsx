"use client";

import { CreditCardIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useChangeSubscriptionCard, usePaymentMethods } from "@/lib/account/hooks";
import type { AccountSubscription } from "@/lib/account/pending-api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

import { cardLabel } from "./status-badges";

type ChangeCardDialogProps = {
  subscription: AccountSubscription;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Pick which saved card pays for a subscription. While past due, the API retries the charge
 * on the new card right away.
 */
export function ChangeCardDialog({ subscription, open, onOpenChange }: ChangeCardDialogProps) {
  const methods = usePaymentMethods();
  const change = useChangeSubscriptionCard();
  const [picked, setPicked] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = picked ?? subscription.payment_method_id ?? methods.data?.find((m) => m.is_default)?.id ?? null;
  // Past due: saving even the same card queues a retry, so it is always allowed.
  const unchanged = selected === subscription.payment_method_id && subscription.status !== "past_due";

  function close(next: boolean) {
    if (change.isPending) return;
    onOpenChange(next);
    if (!next) {
      setPicked(null);
      setError(null);
    }
  }

  async function save() {
    if (selected === null) return;
    setError(null);
    try {
      await change.mutateAsync({ subscriptionId: subscription.id, paymentMethodId: selected });
      toast.success(
        subscription.status === "past_due"
          ? "Card saved. We'll retry the payment in a moment."
          : `${subscription.product_name} will be charged to the new card.`,
      );
      close(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change card</DialogTitle>
          <DialogDescription>Choose the card that pays for {subscription.product_name}.</DialogDescription>
        </DialogHeader>
        {methods.isPending ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading cards">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : methods.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(methods.error)}{" "}
            <button type="button" className="underline underline-offset-4" onClick={() => methods.refetch()}>
              Try again
            </button>
          </p>
        ) : methods.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">You have no saved cards yet. Add one first, then come back here.</p>
        ) : (
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Saved cards</legend>
            {methods.data.map((pm) => (
              <label
                key={pm.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  selected === pm.id && "border-primary bg-muted/50",
                )}
              >
                <input
                  type="radio"
                  name={`card-${subscription.id}`}
                  value={pm.id}
                  checked={selected === pm.id}
                  onChange={() => setPicked(pm.id)}
                  className="size-4 accent-primary"
                />
                <CreditCardIcon className="size-4 text-muted-foreground" aria-hidden />
                <span className="flex-1 font-medium">{cardLabel(pm)}</span>
                {pm.exp_month && pm.exp_year ? (
                  <span className="text-muted-foreground">
                    Expires {String(pm.exp_month).padStart(2, "0")}/{pm.exp_year}
                  </span>
                ) : null}
              </label>
            ))}
          </fieldset>
        )}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Link href="/account/payment-methods" className={buttonVariants({ variant: "outline" })}>
            Add a card
          </Link>
          <Button onClick={save} disabled={selected === null || unchanged || change.isPending}>
            {change.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
            Use this card
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
