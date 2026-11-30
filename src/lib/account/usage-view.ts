import type { Schema } from "@/lib/api";

export type TierCharge = Schema<"TierChargeOut">;
export type Tier = Schema<"TierOut">;

/** "1–1,000", "1,001–10,000", "10,001+" for a tier's unit range. */
export function tierRangeLabel(fromUnit: number, upTo: number | null): string {
  const fmt = (n: number) => n.toLocaleString("en-US");
  if (upTo === null) return `${fmt(fromUnit)}+`;
  if (upTo === fromUnit) return fmt(fromUnit);
  return `${fmt(fromUnit)}–${fmt(upTo)}`;
}

/** The meter's price list as rows with explicit ranges (tiers come as "up_to" boundaries). */
export function tierRanges(tiers: readonly Tier[]): { fromUnit: number; upTo: number | null; unitCents: number }[] {
  let from = 1;
  return tiers.map((tier) => {
    const row = { fromUnit: from, upTo: tier.up_to, unitCents: tier.unit_cents };
    if (tier.up_to !== null) from = tier.up_to + 1;
    return row;
  });
}

/**
 * Merge the per-month tier charges of one meter into one breakdown per tier (a meter's
 * estimate can include late events from an earlier month, each priced in its own month).
 * Integer sums only.
 */
export function mergeTierCharges(months: readonly { tiers: readonly TierCharge[] }[]): TierCharge[] {
  const byTier = new Map<string, TierCharge>();
  for (const month of months) {
    for (const t of month.tiers) {
      const key = `${t.from_unit}:${t.up_to ?? "inf"}:${t.unit_cents}`;
      const existing = byTier.get(key);
      if (existing) {
        existing.units += t.units;
        existing.amount_cents += t.amount_cents;
      } else {
        byTier.set(key, { ...t });
      }
    }
  }
  return [...byTier.values()].sort((a, b) => a.from_unit - b.from_unit);
}

/** "12,345 API calls". */
export function formatQuantity(quantity: number, unit: string): string {
  return `${quantity.toLocaleString("en-US")} ${unit}`;
}
