"use client";

import { Loader2Icon, MinusIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { errorMessage } from "@/lib/errors";
import { MAX_QUANTITY, MIN_QUANTITY, useRemoveCartItem, useUpdateCartItem } from "@/lib/shop/cart";
import { isTrialLine, lineBillingNote, unitPriceLabel } from "@/lib/shop/cart-display";
import { priceOptionLabel } from "@/lib/shop/pricing";
import { productPath } from "@/lib/shop/seo";
import type { CartItem } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return MIN_QUANTITY;
  return Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.trunc(value)));
}

/** One cart line: name, billing note, quantity stepper, remove, and the line total. */
export function CartLine({ item, currency }: { item: CartItem; currency: string }) {
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const quantityId = useId();
  // What the user is typing; null means "show the cart's quantity".
  const [draft, setDraft] = useState<string | null>(null);
  const busy = update.isPending || remove.isPending;
  const note = lineBillingNote(item, currency);
  const error = update.error ?? remove.error;

  function setQuantity(next: number) {
    const quantity = clampQuantity(next);
    setDraft(null);
    if (quantity !== item.quantity) update.mutate({ itemId: item.id, quantity });
  }

  return (
    <li className={cn("flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-6", !item.available && "opacity-75")}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link href={productPath(item.product_slug)} className="font-medium hover:underline">
          {item.product_name}
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{priceOptionLabel({ kind: item.price_kind, interval: item.interval, interval_count: item.interval_count })}</span>
          <span aria-hidden>·</span>
          <span className="tabular-nums">{unitPriceLabel(item, currency)}</span>
          {isTrialLine(item) ? <Badge variant="success">{item.trial_days}-day free trial</Badge> : null}
        </div>
        {note ? (
          <p className="text-sm" data-testid="billing-note">
            {note}
          </p>
        ) : null}
        {!item.available ? (
          <p className="text-sm font-medium text-destructive">No longer available. Remove it to check out.</p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(error)}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        {item.available ? (
          <div className="flex items-center gap-1" role="group" aria-label={`Quantity of ${item.product_name}`}>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setQuantity(item.quantity - 1)}
              disabled={busy || item.quantity <= MIN_QUANTITY}
              aria-label={`Decrease quantity of ${item.product_name}`}
            >
              <MinusIcon aria-hidden />
            </Button>
            <label htmlFor={quantityId} className="sr-only">
              Quantity of {item.product_name}
            </label>
            <Input
              id={quantityId}
              type="number"
              inputMode="numeric"
              min={MIN_QUANTITY}
              max={MAX_QUANTITY}
              value={draft ?? String(item.quantity)}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => draft !== null && setQuantity(Number(draft))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && draft !== null) {
                  e.preventDefault();
                  setQuantity(Number(draft));
                }
              }}
              disabled={busy}
              className="h-7 w-14 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setQuantity(item.quantity + 1)}
              disabled={busy || item.quantity >= MAX_QUANTITY}
              aria-label={`Increase quantity of ${item.product_name}`}
            >
              <PlusIcon aria-hidden />
            </Button>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">Qty {item.quantity}</span>
        )}

        <div className="flex min-w-24 flex-col items-end">
          {item.available ? (
            <>
              <Money cents={item.line_total_cents} currency={currency} className="font-semibold" />
              {isTrialLine(item) ? <span className="text-xs text-muted-foreground">today</span> : null}
              {item.discount_cents > 0 ? (
                <span className="text-xs text-success tabular-nums">
                  −<Money cents={item.discount_cents} currency={currency} className="text-success" /> off
                </span>
              ) : null}
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Not included</span>
          )}
        </div>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => remove.mutate({ itemId: item.id })}
          disabled={busy}
          aria-label={`Remove ${item.product_name} from cart`}
        >
          {remove.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <Trash2Icon aria-hidden />}
        </Button>
      </div>
    </li>
  );
}
