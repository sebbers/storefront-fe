"use client";

import { useId } from "react";

import { Badge } from "@/components/ui/badge";
import { formatBillingCadence, formatMoney, formatPrice, formatTrial } from "@/lib/money";
import { findIntervalPrice, priceOptionLabel, yearlySavings } from "@/lib/shop/pricing";
import type { CatalogPrice } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

/**
 * The product's prices as a radio group (one-time vs monthly vs yearly), with trial and savings
 * badges. Native radio inputs, so arrow keys move between options.
 */
export function PriceOptions({
  prices,
  value,
  onChange,
  legend = "Choose an option",
}: {
  prices: CatalogPrice[];
  value: number | null;
  onChange: (priceId: number) => void;
  legend?: string;
}) {
  const name = useId();
  const savings = yearlySavings(findIntervalPrice(prices, "month"), findIntervalPrice(prices, "year"));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {prices.map((price) => {
        const id = `${name}-${price.id}`;
        const trial = formatTrial(price.trial_days);
        const isYearlySaving = savings && price.interval === "year" && price.interval_count === 1;
        const checked = value === price.id;
        return (
          <label
            key={price.id}
            htmlFor={id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              checked ? "border-primary bg-primary/5" : "hover:bg-muted/50",
            )}
          >
            <input
              id={id}
              type="radio"
              name={name}
              value={price.id}
              checked={checked}
              onChange={() => onChange(price.id)}
              className="mt-1 size-4 accent-primary"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{priceOptionLabel(price)}</span>
                {trial ? <Badge variant="success">{trial}</Badge> : null}
                {isYearlySaving ? <Badge variant="highlight">Save {savings.percent}%</Badge> : null}
              </span>
              {price.kind === "recurring" && price.interval ? (
                <span className="text-xs text-muted-foreground">
                  {formatBillingCadence(price.interval, price.interval_count)}
                  {isYearlySaving ? ` · ${formatMoney(savings.cents, savings.currency)} less than paying monthly` : ""}
                  {price.trial_days > 0 ? " · cancel any time during the trial" : ""}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">Pay once, keep it forever</span>
              )}
            </span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{formatPrice(price)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
