import { describe, expect, it } from "vitest";

import {
  centsToDecimalString,
  currencyDigits,
  formatBillingCadence,
  formatInterval,
  formatIntervalShort,
  formatMoney,
  formatPrice,
  formatTrial,
} from "./money";

describe("centsToDecimalString", () => {
  it.each([
    [0, 2, "0.00"],
    [5, 2, "0.05"],
    [99, 2, "0.99"],
    [100, 2, "1.00"],
    [129900, 2, "1299.00"],
    [-1234, 2, "-12.34"],
    [-5, 2, "-0.05"],
    [1500, 0, "1500"],
    [1234, 3, "1.234"],
  ])("%i with %i digits -> %s", (cents, digits, expected) => {
    expect(centsToDecimalString(cents, digits)).toBe(expected);
  });

  it("rejects non-integer amounts instead of rounding them", () => {
    expect(() => centsToDecimalString(12.5, 2)).toThrow(TypeError);
    expect(() => centsToDecimalString(Number.NaN, 2)).toThrow(TypeError);
  });

  it("stays exact beyond float precision for large amounts", () => {
    expect(centsToDecimalString(9_007_199_254_740_991, 2)).toBe("90071992547409.91");
  });
});

describe("formatMoney", () => {
  it("formats USD cents", () => {
    expect(formatMoney(4900, "USD")).toBe("$49.00");
    expect(formatMoney(129900, "USD")).toBe("$1,299.00");
    expect(formatMoney(0, "USD")).toBe("$0.00");
    expect(formatMoney(1, "USD")).toBe("$0.01");
  });

  it("formats negative amounts (refunds)", () => {
    expect(formatMoney(-2500, "USD")).toBe("-$25.00");
  });

  it("respects each currency's minor units", () => {
    expect(currencyDigits("JPY")).toBe(0);
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
    expect(currencyDigits("EUR")).toBe(2);
    expect(formatMoney(1999, "EUR")).toBe("€19.99");
  });

  it("accepts lower-case currency codes", () => {
    expect(formatMoney(100, "usd")).toBe("$1.00");
  });

  it("does not accumulate float error (0.1 + 0.2 style)", () => {
    // 10 + 20 cents is summed as integers by callers; formatting the result is exact.
    expect(formatMoney(10 + 20, "USD")).toBe("$0.30");
    expect(formatMoney(1_000_000_007, "USD")).toBe("$10,000,000.07");
  });

  it("can drop .00 on whole amounts only", () => {
    expect(formatMoney(4900, "USD", { trimWholeAmounts: true })).toBe("$49");
    expect(formatMoney(4950, "USD", { trimWholeAmounts: true })).toBe("$49.50");
  });

  it("supports compact notation and explicit signs", () => {
    expect(formatMoney(123_456_700, "USD", { notation: "compact" })).toBe("$1.2M");
    expect(formatMoney(500, "USD", { signDisplay: "always" })).toBe("+$5.00");
  });

  it("throws on float input", () => {
    expect(() => formatMoney(19.99, "USD")).toThrow(/integer cents/);
  });
});

describe("intervals and prices", () => {
  it("formats intervals", () => {
    expect(formatInterval("month")).toBe("month");
    expect(formatInterval("month", 3)).toBe("3 months");
    expect(formatInterval("year", 1)).toBe("year");
    expect(formatIntervalShort("month")).toBe("/mo");
    expect(formatIntervalShort("year", 2)).toBe("/2 yr");
    expect(formatBillingCadence("month")).toBe("Billed monthly");
    expect(formatBillingCadence("year")).toBe("Billed yearly");
    expect(formatBillingCadence("month", 3)).toBe("Billed every 3 months");
  });

  it("formats one-time and recurring prices", () => {
    const base = { amount_cents: 900, currency: "USD", interval_count: 1 };
    expect(formatPrice({ ...base, kind: "one_time", interval: null })).toBe("$9.00");
    expect(formatPrice({ ...base, kind: "recurring", interval: "month" })).toBe("$9.00 / month");
    expect(formatPrice({ ...base, amount_cents: 9000, kind: "recurring", interval: "year" })).toBe("$90.00 / year");
    expect(formatPrice({ ...base, kind: "recurring", interval: "month", interval_count: 3 })).toBe("$9.00 / 3 months");
  });

  it("formats trials", () => {
    expect(formatTrial(14)).toBe("14-day free trial");
    expect(formatTrial(0)).toBeNull();
    expect(formatTrial(null)).toBeNull();
  });
});
