import { describe, expect, it } from "vitest";

import { formatDate, formatRelative, toDate, toIso } from "./dates";

describe("formatDate", () => {
  it("treats plain dates as calendar days, not UTC midnight in the local zone", () => {
    expect(formatDate("2026-11-29")).toBe("Nov 29, 2026");
    expect(toIso("2026-11-29")).toBe("2026-11-29");
  });

  it("formats timestamps in a given zone", () => {
    const ts = "2026-11-29T23:30:00Z";
    expect(formatDate(ts, "date", { timeZone: "UTC" })).toBe("Nov 29, 2026");
    expect(formatDate(ts, "date", { timeZone: "Asia/Tokyo" })).toBe("Nov 30, 2026");
    expect(formatDate(ts, "datetime", { timeZone: "UTC" })).toBe("Nov 29, 2026, 11:30 PM");
    expect(formatDate(ts, "month", { timeZone: "UTC" })).toBe("November 2026");
  });

  it("returns an empty string for invalid input", () => {
    expect(formatDate("not a date")).toBe("");
    expect(toIso("not a date")).toBe("");
  });

  it("accepts Date and epoch ms", () => {
    const d = new Date("2026-01-02T00:00:00Z");
    expect(toDate(d)).toBe(d);
    expect(formatDate(d.getTime(), "date", { timeZone: "UTC" })).toBe("Jan 2, 2026");
  });
});

describe("formatRelative", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  it.each([
    ["2026-11-29T11:59:40Z", "just now"],
    ["2026-11-29T11:55:00Z", "5 minutes ago"],
    ["2026-11-29T09:00:00Z", "3 hours ago"],
    ["2026-11-28T12:00:00Z", "yesterday"],
    ["2026-11-26T12:00:00Z", "3 days ago"],
    ["2026-12-01T12:00:00Z", "in 2 days"],
    ["2025-11-29T12:00:00Z", "last year"],
  ])("%s -> %s", (value, expected) => {
    expect(formatRelative(value, now)).toBe(expected);
  });
});
