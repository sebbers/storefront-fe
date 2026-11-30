import { describe, expect, it } from "vitest";

import { findIntervalPrice, intervalOrder, priceOptionLabel, pricingExperimentProps, sortPrices, yearlySavings } from "./pricing";
import { monthly, price, yearly } from "./test-fixtures";

describe("intervalOrder (pricing_page experiment)", () => {
  it("leads with monthly for the control", () => {
    expect(intervalOrder("control")).toEqual(["month", "year"]);
  });
  it("leads with yearly for annual_first", () => {
    expect(intervalOrder("annual_first")).toEqual(["year", "month"]);
  });
  it("falls back to the control order for a failed (null) or unknown assignment", () => {
    expect(intervalOrder(null)).toEqual(["month", "year"]);
    expect(intervalOrder(undefined)).toEqual(["month", "year"]);
    expect(intervalOrder("something_new")).toEqual(["month", "year"]);
  });
  it("counts only assigned, known variants in the experiment", () => {
    expect(pricingExperimentProps("annual_first")).toEqual({ experiment: "pricing_page", variant: "annual_first" });
    expect(pricingExperimentProps("control")).toEqual({ experiment: "pricing_page", variant: "control" });
    expect(pricingExperimentProps(null)).toEqual({ variant: null });
    expect(pricingExperimentProps(undefined)).toEqual({ variant: null });
    expect(pricingExperimentProps("something_new")).toEqual({ variant: null });
  });
});

describe("yearlySavings", () => {
  it("compares twelve monthly payments with the yearly price, in integer cents", () => {
    // ClipStack: $3/mo vs $29/yr -> $36 - $29 = $7, 19%
    expect(yearlySavings(monthly(300), yearly(2900))).toEqual({ cents: 700, percent: 19, currency: "USD" });
    // GeoCode: $29/mo vs $290/yr -> $58 saved, 16.67% -> 16 (rounded down)
    expect(yearlySavings(monthly(2900), yearly(29000))).toEqual({ cents: 5800, percent: 16, currency: "USD" });
  });
  it("is null when yearly saves nothing or the prices don't compare", () => {
    expect(yearlySavings(monthly(500), yearly(6000))).toBeNull();
    expect(yearlySavings(monthly(500), yearly(7000))).toBeNull();
    expect(yearlySavings(monthly(500), undefined)).toBeNull();
    expect(yearlySavings(monthly(500), yearly(4000, { currency: "EUR" }))).toBeNull();
    expect(yearlySavings(monthly(500, { interval_count: 3 }), yearly(4000))).toBeNull();
  });
});

describe("sortPrices / findIntervalPrice", () => {
  it("puts one-time first, then monthly, then yearly", () => {
    const sorted = sortPrices([yearly(2900), price({ id: 5, amount_cents: 1900 }), monthly(300)]);
    expect(sorted.map((p) => p.interval ?? "once")).toEqual(["once", "month", "year"]);
  });
  it("finds the plain monthly and yearly prices", () => {
    const prices = [price(), monthly(300), monthly(800, { id: 12, interval_count: 3 }), yearly(2900)];
    expect(findIntervalPrice(prices, "month")?.amount_cents).toBe(300);
    expect(findIntervalPrice(prices, "year")?.amount_cents).toBe(2900);
  });
  it("labels options", () => {
    expect(priceOptionLabel(price())).toBe("One-time purchase");
    expect(priceOptionLabel(monthly(1))).toBe("Monthly");
    expect(priceOptionLabel(yearly(1))).toBe("Yearly");
    expect(priceOptionLabel(monthly(1, { interval_count: 3 }))).toBe("Every 3 months");
  });
});
