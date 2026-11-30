import { describe, expect, it } from "vitest";

import { bpsToPercent, centsToInput, formatPercent, parseMoneyInput, percentToBps } from "./money-input";

describe("parseMoneyInput", () => {
  it.each([
    ["12.50", 1250],
    ["12.5", 1250],
    ["12", 1200],
    [".5", 50],
    ["0.01", 1],
    ["$1,299.99", 129999],
    [" 7 ", 700],
    ["0.29", 29],
    ["1.10", 110],
    ["12,000", 1200000],
    ["1,234,567.8", 123456780],
  ])("USD %s -> %i cents", (raw, cents) => {
    expect(parseMoneyInput(raw, "USD")).toEqual({ ok: true, cents });
  });

  it("uses the currency's minor units", () => {
    expect(parseMoneyInput("500", "JPY")).toEqual({ ok: true, cents: 500 });
    expect(parseMoneyInput("5.5", "JPY").ok).toBe(false);
  });

  it.each([[""], ["abc"], ["1.234"], ["-5"], ["1.2.3"]])("rejects %j", (raw) => {
    expect(parseMoneyInput(raw, "USD").ok).toBe(false);
  });

  it.each([["12,50"], ["1,5"], ["1,2,3"], ["1234,567"], [",500"], ["1,299,99"], ["1.299,99"]])(
    "refuses a decimal comma or misplaced comma in %j instead of multiplying it",
    (raw) => {
      expect(parseMoneyInput(raw, "USD")).toEqual({
        ok: false,
        message: "Use a point for decimals, like 12.50",
      });
    },
  );

  it("refuses a decimal comma for zero-decimal currencies too", () => {
    expect(parseMoneyInput("5,5", "JPY").ok).toBe(false);
    expect(parseMoneyInput("5,000", "JPY")).toEqual({ ok: true, cents: 5000 });
  });

  it("round-trips through centsToInput", () => {
    expect(centsToInput(1250, "USD")).toBe("12.50");
    expect(parseMoneyInput(centsToInput(129999, "USD"), "USD")).toEqual({ ok: true, cents: 129999 });
  });
});

describe("basis points", () => {
  it.each([
    [725, "7.25"],
    [1000, "10"],
    [5, "0.05"],
    [0, "0"],
    [850, "8.5"],
  ])("%i bps -> %s%%", (bps, text) => {
    expect(bpsToPercent(bps)).toBe(text);
    expect(percentToBps(text)).toBe(bps);
  });
  it("rejects more than two decimals", () => {
    expect(percentToBps("7.255")).toBeNull();
  });
});

describe("formatPercent", () => {
  it("formats ratios and shows a dash for null", () => {
    expect(formatPercent(0.0523)).toBe("5.2%");
    expect(formatPercent(null)).toBe("—");
  });
});
