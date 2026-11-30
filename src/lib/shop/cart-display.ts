/**
 * What the cart page and the order summaries show for each line and for the totals. Pure: the
 * numbers all come from the API (CartOut is already priced); this only decides wording and which
 * rows appear. Arithmetic, where any is needed, is on integer cents.
 */

import { formatIntervalShort, formatMoney } from "@/lib/money";
import type { CartItem, CartOut } from "@/lib/shop/types";

type LinePricing = Pick<
  CartItem,
  "price_kind" | "interval" | "interval_count" | "trial_days" | "unit_amount_cents" | "quantity"
>;

/** What one period costs for this line after any trial: unit price x quantity, in cents. */
export function recurringLineCents(item: Pick<CartItem, "unit_amount_cents" | "quantity">): number {
  return item.unit_amount_cents * item.quantity;
}

export function isTrialLine(item: Pick<CartItem, "price_kind" | "trial_days">): boolean {
  return item.price_kind === "recurring" && item.trial_days > 0;
}

/**
 * The billing note under a line:
 *   one-time               -> null
 *   recurring              -> "$3.00/mo"  (quantity included)
 *   recurring with a trial -> "Free for 14 days, then $3.00/mo"
 */
export function lineBillingNote(item: LinePricing, currency: string): string | null {
  if (item.price_kind !== "recurring" || !item.interval) return null;
  const perPeriod = `${formatMoney(recurringLineCents(item), currency)}${formatIntervalShort(item.interval, item.interval_count)}`;
  if (item.trial_days > 0) {
    return `Free for ${item.trial_days} ${item.trial_days === 1 ? "day" : "days"}, then ${perPeriod}`;
  }
  return perPeriod;
}

/** "$29.00" or "$29.00 each" for a quantity above one. */
export function unitPriceLabel(item: Pick<CartItem, "unit_amount_cents" | "quantity">, currency: string): string {
  const unit = formatMoney(item.unit_amount_cents, currency);
  return item.quantity > 1 ? `${unit} each` : unit;
}

export type SummaryRowKind = "subtotal" | "discount" | "tax" | "total";

export interface SummaryRow {
  kind: SummaryRowKind;
  label: string;
  /** Signed cents: the discount row is negative. */
  cents: number;
}

export interface SummaryTotals {
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  discount_code?: string | null;
  /** Present on a checkout quote; the cart has no tax yet. */
  tax_cents?: number | null;
}

/**
 * The rows of an order summary: Subtotal, Discount (only when there is one), Tax (only when the
 * totals include it) and Total ("Total due today" when trials make some of the cart free today).
 */
export function summaryRows(totals: SummaryTotals, options: { hasTrial?: boolean; taxLabel?: string } = {}): SummaryRow[] {
  const rows: SummaryRow[] = [{ kind: "subtotal", label: "Subtotal", cents: totals.subtotal_cents }];
  if (totals.discount_cents > 0) {
    rows.push({
      kind: "discount",
      label: totals.discount_code ? `Discount (${totals.discount_code})` : "Discount",
      cents: -totals.discount_cents,
    });
  }
  if (totals.tax_cents !== undefined && totals.tax_cents !== null) {
    rows.push({ kind: "tax", label: options.taxLabel ?? "Tax", cents: totals.tax_cents });
  }
  rows.push({ kind: "total", label: options.hasTrial ? "Total due today" : "Total", cents: totals.total_cents });
  return rows;
}

/** Lines that are still for sale (the API leaves unavailable lines out of the totals). */
export function availableItems(cart: Pick<CartOut, "items">): CartItem[] {
  return cart.items.filter((item) => item.available);
}

export function cartHasTrial(cart: Pick<CartOut, "items">): boolean {
  return availableItems(cart).some(isTrialLine);
}

/** The checkout button is blocked while an unavailable line is in the cart (the API refuses it). */
export function cartBlocker(cart: Pick<CartOut, "items">): string | null {
  const gone = cart.items.find((item) => !item.available);
  if (gone) return `${gone.product_name} is no longer available. Remove it to check out.`;
  if (!cart.items.length) return "Your cart is empty.";
  return null;
}
