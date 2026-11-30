/**
 * Turning what an admin typed ("12.50", "$1,299", "7") into integer cents, without floats:
 * the string is split at the decimal point and the digits are concatenated, so "0.1 + 0.2"
 * problems can't happen. Formatting goes through formatMoney / <Money>, never here.
 */

import { centsToDecimalString, currencyDigits } from "@/lib/money";

/** Digits grouped in threes by commas, with an optional decimal part: "1,299.99", "12,000". */
const THOUSANDS = /^\d{1,3}(,\d{3})+(\.\d*)?$/;

export type MoneyParse = { ok: true; cents: number } | { ok: false; message: string };

/** Parse an amount typed in major units into integer minor units for `currency`. */
export function parseMoneyInput(raw: string, currency: string): MoneyParse {
  const digits = currencyDigits(currency);
  const spaced = raw.trim().replace(/\s/g, "").replace(/^[$€£¥]/, "");
  if (spaced === "") return { ok: false, message: "Enter an amount" };
  if (spaced.startsWith("-")) return { ok: false, message: "The amount can't be negative" };
  // Commas are only thousands separators ("1,299.99"). A decimal comma ("12,50") must not
  // silently become 1250.00, so anything else with a comma is refused.
  if (spaced.includes(",") && !THOUSANDS.test(spaced)) {
    return { ok: false, message: "Use a point for decimals, like 12.50" };
  }
  const text = spaced.replace(/,/g, "");
  const pattern = digits === 0 ? /^\d+$/ : new RegExp(`^(\\d+)(?:\\.(\\d{0,${digits}}))?$|^\\.(\\d{1,${digits}})$`);
  const match = pattern.exec(text);
  if (!match) {
    return {
      ok: false,
      message: digits === 0 ? "Enter a whole amount" : `Enter an amount like 12.50 (at most ${digits} decimals)`,
    };
  }
  const whole = digits === 0 ? text : (match[1] ?? "0");
  const frac = digits === 0 ? "" : (match[2] ?? match[3] ?? "").padEnd(digits, "0");
  const cents = Number((whole + frac).replace(/^0+(?=\d)/, ""));
  if (!Number.isSafeInteger(cents)) return { ok: false, message: "That amount is too large" };
  return { ok: true, cents };
}

/** Cents back into the input's text form: (1250, "USD") -> "12.50". */
export function centsToInput(cents: number, currency: string): string {
  return centsToDecimalString(cents, currencyDigits(currency));
}

/** Basis points as a percent string without floats: 725 -> "7.25", 1000 -> "10", 5 -> "0.05". */
export function bpsToPercent(bps: number): string {
  const text = centsToDecimalString(bps, 2);
  return text.replace(/\.?0+$/, "") || "0";
}

/** "7.25" (percent) -> 725 basis points, or null when it isn't a percent with ≤ 2 decimals. */
export function percentToBps(raw: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(raw.trim().replace(/%$/, ""));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** A ratio (0.0523) as a percent label ("5.23%"). For rates and fractions only, never money. */
export function formatPercent(ratio: number | null | undefined, fractionDigits = 1): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "percent",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(ratio);
}

/** A whole count with grouping: 12345 -> "12,345". */
export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** A difference of two rates in percentage points: 0.0123 -> "+1.23 pp". */
export function formatPoints(diff: number | null | undefined, fractionDigits = 2): string {
  if (diff === null || diff === undefined || Number.isNaN(diff)) return "—";
  return `${new Intl.NumberFormat("en-US", { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits, signDisplay: "exceptZero" }).format(diff * 100)} pp`;
}

/** A p-value: "< 0.001" below a thousandth, else 3 decimals. */
export function formatPValue(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(p)) return "—";
  return p < 0.001 ? "< 0.001" : p.toFixed(3);
}
