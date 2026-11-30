import { describe, expect, it } from "vitest";

import {
  addDays,
  dayRangeToInstants,
  daysInRange,
  isPlainDate,
  matchPreset,
  presetRange,
  previousMonth,
  previousRange,
  validateRange,
} from "./date-range";

describe("isPlainDate", () => {
  it.each([
    ["2026-11-29", true],
    ["2024-02-29", true],
    ["2026-02-29", false],
    ["2026-13-01", false],
    ["2026-1-01", false],
    ["", false],
  ])("%s -> %s", (value, expected) => {
    expect(isPlainDate(value)).toBe(expected);
  });
});

describe("day arithmetic", () => {
  it("adds days across month, year and DST boundaries", () => {
    expect(addDays("2026-11-29", 3)).toBe("2026-12-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts days inclusively", () => {
    expect(daysInRange({ from: "2026-11-01", to: "2026-11-30" })).toBe(30);
    expect(daysInRange({ from: "2026-11-29", to: "2026-11-29" })).toBe(1);
  });
});

describe("presetRange", () => {
  const today = "2026-11-29";
  it.each([
    ["7d", "2026-11-23", 7],
    ["30d", "2026-10-31", 30],
    ["90d", "2026-09-01", 90],
    ["12m", "2025-11-30", 365],
    ["mtd", "2026-11-01", 29],
    ["ytd", "2026-01-01", 333],
  ] as const)("%s starts on %s and spans %i days ending today", (preset, from, days) => {
    const range = presetRange(preset, today);
    expect(range).toEqual({ from, to: today });
    expect(daysInRange(range)).toBe(days);
    expect(validateRange(range)).toBeNull();
  });

  it("recognises a preset range and reports custom ones as null", () => {
    expect(matchPreset({ from: "2026-10-31", to: today }, today)).toBe("30d");
    expect(matchPreset({ from: "2026-10-30", to: today }, today)).toBeNull();
  });
});

describe("validateRange", () => {
  it("accepts a valid range", () => {
    expect(validateRange({ from: "2026-01-01", to: "2026-01-31" })).toBeNull();
  });

  it("points at the missing field", () => {
    expect(validateRange({ from: "", to: "2026-01-31" })?.field).toBe("from");
    expect(validateRange({ from: "2026-01-01", to: "" })?.field).toBe("to");
  });

  it("rejects a start after the end", () => {
    expect(validateRange({ from: "2026-02-01", to: "2026-01-31" })).toEqual({
      field: "from",
      message: "The start date must be on or before the end date",
    });
  });

  it("allows exactly the maximum and rejects one day more (the API's 366-day limit)", () => {
    expect(validateRange({ from: "2025-11-29", to: "2026-11-29" })).toBeNull(); // 366 days
    expect(validateRange({ from: "2025-11-28", to: "2026-11-29" })?.message).toBe("The range can be at most 366 days");
    expect(validateRange({ from: "2026-11-01", to: "2026-11-10" }, 7)?.message).toBe("The range can be at most 7 days");
  });
});

describe("previousRange", () => {
  it("is the same length, ending the day before", () => {
    expect(previousRange({ from: "2026-11-01", to: "2026-11-30" })).toEqual({ from: "2026-10-02", to: "2026-10-31" });
  });
});

describe("dayRangeToInstants", () => {
  it("turns inclusive days into half-open UTC instants", () => {
    expect(dayRangeToInstants({ from: "2026-11-01", to: "2026-11-30" })).toEqual({
      from: "2026-11-01T00:00:00Z",
      to: "2026-12-01T00:00:00Z",
    });
  });
  it("leaves out empty or invalid sides", () => {
    expect(dayRangeToInstants({ from: "", to: "2026-02-30" })).toEqual({ from: undefined, to: undefined });
  });
});

describe("previousMonth", () => {
  it("wraps January", () => {
    expect(previousMonth("2026-01-15")).toBe("2025-12");
    expect(previousMonth("2026-11-29")).toBe("2026-10");
  });
});
