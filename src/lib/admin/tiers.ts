/**
 * Graduated usage tiers (meters). The editor works on rows of strings (what the inputs hold);
 * `validateTierRows` turns them into the API's TierIn[] with the same rules the API checks
 * (app/domain/tiers.py `parse_tiers`), and `priceTiers` previews what a quantity costs.
 */

import type { Schema } from "@/lib/api";
import { centsToInput, parseMoneyInput } from "@/lib/admin/money-input";

export type TierIn = Schema<"TierIn">;

export const MAX_TIERS = 50;

export interface TierRow {
  /** Stable key for React lists. */
  id: string;
  /** Upper bound in units, inclusive. Empty on the last (open-ended) row. */
  upTo: string;
  /** Unit price in major units ("0.02"). */
  unitPrice: string;
}

export interface TierRowErrors {
  upTo?: string;
  unitPrice?: string;
}

export type TierValidation =
  | { ok: true; tiers: TierIn[] }
  | { ok: false; rowErrors: TierRowErrors[]; formError: string | null };

let rowCounter = 0;
export function newTierRow(upTo = "", unitPrice = ""): TierRow {
  rowCounter += 1;
  return { id: `tier-${rowCounter}`, upTo, unitPrice };
}

export function tiersToRows(tiers: readonly { up_to: number | null; unit_cents: number }[], currency = "USD"): TierRow[] {
  return tiers.map((t) => newTierRow(t.up_to === null ? "" : String(t.up_to), centsToInput(t.unit_cents, currency)));
}

/** The editor's starting point: one open-ended tier. */
export function defaultTierRows(): TierRow[] {
  return [newTierRow("", "")];
}

/**
 * Add a row before the open-ended last one, with an upper bound past the previous bound so the
 * list stays ascending.
 */
export function insertTierRow(rows: TierRow[]): TierRow[] {
  if (rows.length >= MAX_TIERS) return rows;
  const bounded = rows.slice(0, -1);
  const last = rows.at(-1) ?? newTierRow();
  const previous = Number(bounded.at(-1)?.upTo);
  const suggested = Number.isSafeInteger(previous) && previous > 0 ? String(previous * 10) : "1000";
  return [...bounded, newTierRow(suggested, last.unitPrice), last];
}

/** Remove a row; the open-ended last row can't be removed while it is the only one. */
export function removeTierRow(rows: TierRow[], id: string): TierRow[] {
  if (rows.length <= 1) return rows;
  const next = rows.filter((r) => r.id !== id);
  if (next.length && next.at(-1)!.upTo !== "" && rows.at(-1)!.id === id) {
    // The open-ended row was removed: the new last row becomes open-ended.
    next[next.length - 1] = { ...next[next.length - 1], upTo: "" };
  }
  return next;
}

export function validateTierRows(rows: readonly TierRow[], currency = "USD"): TierValidation {
  if (rows.length === 0) return { ok: false, rowErrors: [], formError: "A meter needs at least one tier" };
  if (rows.length > MAX_TIERS) return { ok: false, rowErrors: [], formError: `A meter can have at most ${MAX_TIERS} tiers` };

  const rowErrors: TierRowErrors[] = rows.map(() => ({}));
  const tiers: TierIn[] = [];
  let previous = 0;
  rows.forEach((row, i) => {
    const isLast = i === rows.length - 1;
    let upTo: number | null = null;
    if (isLast) {
      if (row.upTo.trim() !== "") rowErrors[i].upTo = "The last tier is open-ended: leave it empty";
    } else if (!/^\d+$/.test(row.upTo.trim()) || Number(row.upTo) <= 0) {
      rowErrors[i].upTo = "Enter a whole number of units above 0";
    } else {
      upTo = Number(row.upTo);
      if (!Number.isSafeInteger(upTo)) rowErrors[i].upTo = "That number is too large";
      else if (upTo <= previous) rowErrors[i].upTo = `Must be more than ${previous.toLocaleString("en-US")}`;
      else previous = upTo;
    }
    const price = parseMoneyInput(row.unitPrice === "" ? "" : row.unitPrice, currency);
    if (!price.ok) rowErrors[i].unitPrice = row.unitPrice.trim() === "" ? "Enter a unit price (0 for free)" : price.message;
    tiers.push({ up_to: upTo, unit_cents: price.ok ? price.cents : 0 });
  });

  if (rowErrors.some((e) => e.upTo || e.unitPrice)) return { ok: false, rowErrors, formError: null };
  return { ok: true, tiers };
}

export interface TierCharge {
  fromUnit: number;
  upTo: number | null;
  unitCents: number;
  units: number;
  amountCents: number;
}

/** Graduated price of `quantity` units: each unit is charged at its own tier's rate. */
export function priceTiers(tiers: readonly TierIn[], quantity: number): { amountCents: number; charges: TierCharge[] } {
  let lower = 0;
  let amountCents = 0;
  const charges: TierCharge[] = [];
  for (const tier of tiers) {
    const upper = tier.up_to === null ? quantity : Math.min(quantity, tier.up_to);
    const units = Math.max(upper - lower, 0);
    const amount = units * tier.unit_cents;
    charges.push({ fromUnit: lower + 1, upTo: tier.up_to, unitCents: tier.unit_cents, units, amountCents: amount });
    amountCents += amount;
    if (tier.up_to !== null) lower = Math.max(lower, tier.up_to);
  }
  return { amountCents, charges };
}

/** "1 – 1,000", "1,001 – 10,000", "10,001 +". */
export function tierRangeLabel(fromUnit: number, upTo: number | null): string {
  const from = fromUnit.toLocaleString("en-US");
  return upTo === null ? `${from} +` : `${from} – ${upTo.toLocaleString("en-US")}`;
}
