import { describe, expect, it } from "vitest";

import { cartBlocker, cartHasTrial, lineBillingNote, summaryRows, unitPriceLabel } from "./cart-display";
import { cart, cartItem } from "./test-fixtures";

const trialLine = cartItem({
  price_kind: "recurring",
  interval: "month",
  trial_days: 14,
  unit_amount_cents: 300,
  subtotal_cents: 0,
  line_total_cents: 0,
});

describe("lineBillingNote", () => {
  it("is empty for one-time lines", () => {
    expect(lineBillingNote(cartItem(), "USD")).toBeNull();
  });
  it("shows the period price for a recurring line", () => {
    expect(lineBillingNote(cartItem({ price_kind: "recurring", interval: "year", unit_amount_cents: 2900 }), "USD")).toBe("$29.00/yr");
  });
  it("shows a trial line as free for N days then the price", () => {
    expect(lineBillingNote(trialLine, "USD")).toBe("Free for 14 days, then $3.00/mo");
    expect(lineBillingNote({ ...trialLine, trial_days: 1 }, "USD")).toBe("Free for 1 day, then $3.00/mo");
  });
  it("multiplies by quantity in integer cents", () => {
    expect(lineBillingNote({ ...trialLine, quantity: 3 }, "USD")).toBe("Free for 14 days, then $9.00/mo");
    expect(lineBillingNote(cartItem({ price_kind: "recurring", interval: "month", interval_count: 3, unit_amount_cents: 2500 }), "USD")).toBe(
      "$25.00/3 mo",
    );
  });
  it("formats other currencies' minor units", () => {
    expect(lineBillingNote({ ...trialLine, unit_amount_cents: 500 }, "JPY")).toBe("Free for 14 days, then ¥500/mo");
  });
});

describe("summaryRows", () => {
  it("shows subtotal and total, no discount row without a discount", () => {
    expect(summaryRows(cart()).map((r) => [r.kind, r.cents])).toEqual([
      ["subtotal", 2900],
      ["total", 2900],
    ]);
  });
  it("adds a negative discount row labelled with the code", () => {
    const rows = summaryRows(cart({ subtotal_cents: 5000, discount_cents: 500, total_cents: 4500, discount_code: "WELCOME10" }));
    expect(rows.map((r) => [r.label, r.cents])).toEqual([
      ["Subtotal", 5000],
      ["Discount (WELCOME10)", -500],
      ["Total", 4500],
    ]);
  });
  it("adds tax when the totals include it, and says 'due today' with trials", () => {
    const rows = summaryRows({ subtotal_cents: 2900, discount_cents: 0, tax_cents: 210, total_cents: 3110 }, { hasTrial: true, taxLabel: "Tax (CA)" });
    expect(rows.map((r) => r.label)).toEqual(["Subtotal", "Tax (CA)", "Total due today"]);
  });
});

describe("cart helpers", () => {
  it("labels unit prices", () => {
    expect(unitPriceLabel(cartItem(), "USD")).toBe("$29.00");
    expect(unitPriceLabel(cartItem({ quantity: 2 }), "USD")).toBe("$29.00 each");
  });
  it("knows when a cart has a trial", () => {
    expect(cartHasTrial(cart())).toBe(false);
    expect(cartHasTrial(cart({ items: [trialLine] }))).toBe(true);
    expect(cartHasTrial(cart({ items: [{ ...trialLine, available: false }] }))).toBe(false);
  });
  it("blocks checkout for an unavailable line or an empty cart", () => {
    expect(cartBlocker(cart())).toBeNull();
    expect(cartBlocker(cart({ items: [] }))).toMatch(/empty/);
    expect(cartBlocker(cart({ items: [cartItem({ available: false, product_name: "Retro UI Kit" })] }))).toMatch(/Retro UI Kit is no longer available/);
  });
});
