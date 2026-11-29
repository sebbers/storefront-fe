/**
 * The only place money is formatted. Amounts are integer minor units ("cents") plus an ISO 4217
 * currency, exactly as the API sends them. Nothing here does float arithmetic on an amount:
 * cents are turned into a decimal *string* ("-12.34") and handed to Intl.NumberFormat, which
 * formats decimal strings exactly.
 *
 * Do arithmetic (sums, quantities) on the integer cents, then format the result once.
 */

import type { components } from "@sebbers/storefront-contracts";

export type Price = components["schemas"]["PriceOut"];
export type Interval = NonNullable<Price["interval"]>;

export const DEFAULT_LOCALE = "en-US";

export interface FormatMoneyOptions {
  locale?: string;
  /** "standard" ($1,234.00) or "compact" ($1.2K), for dashboards. Default standard. */
  notation?: "standard" | "compact";
  /** Drop ".00" on whole amounts ($12 instead of $12.00). Default false. */
  trimWholeAmounts?: boolean;
  /** Show "+" on positive amounts (deltas). Default false. */
  signDisplay?: "auto" | "always" | "exceptZero" | "never";
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatter(locale: string, currency: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${currency}|${JSON.stringify(options)}`;
  let f = formatterCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { style: "currency", currency, ...options });
    formatterCache.set(key, f);
  }
  return f;
}

/** How many minor units the currency has (USD 2, JPY 0, KWD 3), per Intl's ISO 4217 data. */
export function currencyDigits(currency: string): number {
  return formatter(DEFAULT_LOCALE, currency.toUpperCase(), {}).resolvedOptions().maximumFractionDigits ?? 2;
}

/** Integer minor units to an exact decimal string: (-1234, 2) -> "-12.34"; (5, 2) -> "0.05". */
export function centsToDecimalString(cents: number, digits: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new TypeError(`Money must be integer cents, got ${cents}`);
  }
  const negative = cents < 0;
  const abs = String(Math.abs(cents));
  if (digits === 0) return (negative ? "-" : "") + abs;
  const padded = abs.padStart(digits + 1, "0");
  const whole = padded.slice(0, -digits);
  const frac = padded.slice(-digits);
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/**
 * Format integer cents in a currency: formatMoney(129900, "USD") -> "$1,299.00".
 * Throws on a non-integer amount: that is a bug upstream, and silently rounding would hide it.
 */
export function formatMoney(cents: number, currency: string, options: FormatMoneyOptions = {}): string {
  const code = currency.toUpperCase();
  const { locale = DEFAULT_LOCALE, notation = "standard", trimWholeAmounts = false, signDisplay = "auto" } = options;
  const digits = currencyDigits(code);
  const decimal = centsToDecimalString(cents, digits);
  const whole = digits === 0 || cents % 10 ** digits === 0;
  const fmtOptions: Intl.NumberFormatOptions = { notation, signDisplay };
  if (notation === "compact") {
    fmtOptions.maximumFractionDigits = 1;
  } else if (trimWholeAmounts && whole) {
    fmtOptions.minimumFractionDigits = 0;
    fmtOptions.maximumFractionDigits = 0;
  }
  // Intl.NumberFormat formats numeric strings exactly (ES2023); the cast is only for older lib typings.
  return formatter(locale, code, fmtOptions).format(decimal as unknown as number);
}

/** "month", "3 months", "year". */
export function formatInterval(interval: Interval, count = 1): string {
  if (count === 1) return interval;
  return `${count} ${interval}s`;
}

/** "/mo", "/yr", "/3 mo": the short suffix used next to a price. */
export function formatIntervalShort(interval: Interval, count = 1): string {
  const unit = interval === "month" ? "mo" : "yr";
  return count === 1 ? `/${unit}` : `/${count} ${unit}`;
}

/** "Billed monthly", "Billed every 3 months", "Billed yearly". */
export function formatBillingCadence(interval: Interval, count = 1): string {
  if (count === 1) return interval === "month" ? "Billed monthly" : "Billed yearly";
  return `Billed every ${formatInterval(interval, count)}`;
}

/**
 * A price as shown on product and cart pages:
 *   one-time   -> "$49.00"
 *   recurring  -> "$9.00 / month", "$90.00 / year", "$25.00 / 3 months"
 */
export function formatPrice(
  price: Pick<Price, "amount_cents" | "currency" | "kind" | "interval" | "interval_count">,
  options: FormatMoneyOptions = {},
): string {
  const amount = formatMoney(price.amount_cents, price.currency, options);
  if (price.kind !== "recurring" || !price.interval) return amount;
  return `${amount} / ${formatInterval(price.interval, price.interval_count)}`;
}

/** "14-day free trial", or null when there is none. */
export function formatTrial(trialDays: number | null | undefined): string | null {
  if (!trialDays || trialDays <= 0) return null;
  return `${trialDays}-day free trial`;
}
