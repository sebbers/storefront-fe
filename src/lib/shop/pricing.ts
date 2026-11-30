/**
 * Price option logic shared by product pages and the pricing page. Pure (no React, no fetch), so
 * server and client code can both use it. Amounts stay integer cents: savings are computed on
 * integers and formatted once by the caller.
 */

import type { CatalogPrice } from "@/lib/shop/types";

export type BillingInterval = "month" | "year";

/** The "pricing_page" experiment (storefront-api app/domain/experiments.py). */
export const PRICING_EXPERIMENT = "pricing_page";
export const PRICING_VARIANTS = { control: "control", annualFirst: "annual_first" } as const;

/**
 * Which billing interval the pricing page shows first for a variant. "annual_first" leads with
 * yearly prices; the control, an unknown variant and a failed assignment (null) lead with monthly.
 */
export function intervalOrder(variant: string | null | undefined): [BillingInterval, BillingInterval] {
  return variant === PRICING_VARIANTS.annualFirst ? ["year", "month"] : ["month", "year"];
}

const KNOWN_VARIANTS = new Set<string>(Object.values(PRICING_VARIANTS));

/**
 * Experiment properties for pricing_view / add_to_cart. Only a visitor who was assigned a variant
 * this page knows how to render is counted in the experiment: a failed assignment (null) or an
 * unknown variant (shown as the control layout) reports `variant: null` and no `experiment`, so
 * those visitors don't inflate the control arm or get counted under a variant they never saw.
 */
export function pricingExperimentProps(
  variant: string | null | undefined,
): { experiment: string; variant: string } | { variant: null } {
  return variant && KNOWN_VARIANTS.has(variant) ? { experiment: PRICING_EXPERIMENT, variant } : { variant: null };
}

const KIND_RANK: Record<CatalogPrice["kind"], number> = { one_time: 0, recurring: 1 };
const INTERVAL_RANK: Record<BillingInterval, number> = { month: 0, year: 1 };

/** One-time first, then monthly, then yearly; cheapest first within each group. */
export function sortPrices<T extends CatalogPrice>(prices: readonly T[]): T[] {
  return [...prices].sort(
    (a, b) =>
      KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
      (a.interval ? INTERVAL_RANK[a.interval] : 0) - (b.interval ? INTERVAL_RANK[b.interval] : 0) ||
      a.interval_count - b.interval_count ||
      a.amount_cents - b.amount_cents,
  );
}

/** The plain monthly or yearly price (interval_count 1), if the product has one. */
export function findIntervalPrice<T extends CatalogPrice>(prices: readonly T[], interval: BillingInterval): T | undefined {
  return sortPrices(prices).find((p) => p.kind === "recurring" && p.interval === interval && p.interval_count === 1);
}

export function hasRecurringPrice(prices: readonly CatalogPrice[]): boolean {
  return prices.some((p) => p.kind === "recurring");
}

/** The cheapest price, for "from $X" on product cards. */
export function lowestPrice<T extends CatalogPrice>(prices: readonly T[]): T | undefined {
  return [...prices].sort((a, b) => a.amount_cents - b.amount_cents)[0];
}

export interface YearlySavings {
  /** 12 x monthly minus yearly, in cents. Always > 0. */
  cents: number;
  /** Whole percent saved against paying monthly for a year, rounded down. */
  percent: number;
  currency: string;
}

/**
 * What paying yearly saves over twelve monthly payments, or null when it saves nothing (or the
 * two prices aren't comparable: different currencies, or not plain month/year prices).
 */
export function yearlySavings(monthly: CatalogPrice | undefined, yearly: CatalogPrice | undefined): YearlySavings | null {
  if (!monthly || !yearly) return null;
  if (monthly.currency !== yearly.currency) return null;
  if (monthly.interval !== "month" || yearly.interval !== "year") return null;
  if (monthly.interval_count !== 1 || yearly.interval_count !== 1) return null;
  const twelveMonths = monthly.amount_cents * 12;
  const cents = twelveMonths - yearly.amount_cents;
  if (cents <= 0 || twelveMonths <= 0) return null;
  return { cents, percent: Math.floor((cents * 100) / twelveMonths), currency: yearly.currency };
}

/** A short label for a price option: "One-time purchase", "Monthly", "Yearly", "Every 3 months". */
export function priceOptionLabel(price: Pick<CatalogPrice, "kind" | "interval" | "interval_count">): string {
  if (price.kind !== "recurring" || !price.interval) return "One-time purchase";
  if (price.interval_count === 1) return price.interval === "month" ? "Monthly" : "Yearly";
  return `Every ${price.interval_count} ${price.interval}s`;
}
