import { describe, expect, it } from "vitest";

import { insertTierRow, newTierRow, priceTiers, removeTierRow, tierRangeLabel, tiersToRows, validateTierRows } from "./tiers";

const rows = (...pairs: [string, string][]) => pairs.map(([upTo, price]) => newTierRow(upTo, price));

describe("validateTierRows", () => {
  it("turns valid rows into integer-cent tiers with an open-ended last tier", () => {
    expect(validateTierRows(rows(["1000", "0"], ["10000", "0.02"], ["", "0.01"]))).toEqual({
      ok: true,
      tiers: [
        { up_to: 1000, unit_cents: 0 },
        { up_to: 10000, unit_cents: 2 },
        { up_to: null, unit_cents: 1 },
      ],
    });
  });

  it("accepts a single open-ended tier", () => {
    expect(validateTierRows(rows(["", "1.50"]))).toEqual({ ok: true, tiers: [{ up_to: null, unit_cents: 150 }] });
  });

  it("requires bounds to be positive whole numbers, strictly ascending", () => {
    const result = validateTierRows(rows(["100", "1"], ["100", "1"], ["abc", "1"], ["0", "1"], ["", "1"]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rowErrors[0]).toEqual({});
    expect(result.rowErrors[1].upTo).toBe("Must be more than 100");
    expect(result.rowErrors[2].upTo).toBe("Enter a whole number of units above 0");
    expect(result.rowErrors[3].upTo).toBe("Enter a whole number of units above 0");
  });

  it("requires a unit price on every row, in whole cents", () => {
    const result = validateTierRows(rows(["10", ""], ["", "0.005"]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rowErrors[0].unitPrice).toBe("Enter a unit price (0 for free)");
    expect(result.rowErrors[1].unitPrice).toMatch(/at most 2 decimals/);
  });

  it("rejects a bound on the last row, and empty or oversized lists", () => {
    const last = validateTierRows(rows(["10", "1"], ["20", "1"]));
    expect(!last.ok && last.rowErrors[1].upTo).toBe("The last tier is open-ended: leave it empty");
    expect(validateTierRows([])).toEqual({ ok: false, rowErrors: [], formError: "A meter needs at least one tier" });
    const many = Array.from({ length: 51 }, (_, i) => newTierRow(String(i + 1), "1"));
    expect(validateTierRows(many)).toMatchObject({ ok: false, formError: "A meter can have at most 50 tiers" });
  });
});

describe("priceTiers (graduated)", () => {
  const tiers = [
    { up_to: 1000, unit_cents: 0 },
    { up_to: 10000, unit_cents: 2 },
    { up_to: null, unit_cents: 1 },
  ];

  it.each([
    [0, 0],
    [1000, 0],
    [1001, 2],
    [10000, 18000],
    [12500, 20500],
  ])("%i units cost %i cents", (quantity, cents) => {
    expect(priceTiers(tiers, quantity).amountCents).toBe(cents);
  });

  it("breaks the amount down per tier", () => {
    expect(priceTiers(tiers, 12500).charges).toEqual([
      { fromUnit: 1, upTo: 1000, unitCents: 0, units: 1000, amountCents: 0 },
      { fromUnit: 1001, upTo: 10000, unitCents: 2, units: 9000, amountCents: 18000 },
      { fromUnit: 10001, upTo: null, unitCents: 1, units: 2500, amountCents: 2500 },
    ]);
  });
});

describe("row editing", () => {
  it("inserts a new bounded row before the open-ended one, past the previous bound", () => {
    const start = rows(["1000", "0"], ["", "0.01"]);
    const next = insertTierRow(start);
    expect(next.map((r) => r.upTo)).toEqual(["1000", "10000", ""]);
    expect(insertTierRow(rows(["", "1"])).map((r) => r.upTo)).toEqual(["1000", ""]);
  });

  it("keeps the last row open-ended when it is removed", () => {
    const start = rows(["1000", "0"], ["5000", "2"], ["", "1"]);
    const next = removeTierRow(start, start[2].id);
    expect(next.map((r) => r.upTo)).toEqual(["1000", ""]);
    expect(removeTierRow(rows(["", "1"]), "x")).toHaveLength(1);
  });

  it("round-trips API tiers into rows", () => {
    expect(tiersToRows([{ up_to: 100, unit_cents: 250 }, { up_to: null, unit_cents: 0 }]).map((r) => [r.upTo, r.unitPrice])).toEqual([
      ["100", "2.50"],
      ["", "0.00"],
    ]);
  });

  it("labels ranges", () => {
    expect(tierRangeLabel(1, 1000)).toBe("1 – 1,000");
    expect(tierRangeLabel(10001, null)).toBe("10,001 +");
  });
});
