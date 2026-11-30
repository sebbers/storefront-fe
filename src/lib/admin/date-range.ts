/**
 * Date ranges for the admin console. Everything is a plain calendar date ("2026-11-29") in UTC,
 * which is how the API buckets days (GET /admin/metrics "from"/"to" are inclusive UTC days).
 * Day arithmetic works on UTC midnights, so it never drifts across DST changes.
 */

export const MAX_RANGE_DAYS = 366;

export type RangePreset = "7d" | "30d" | "90d" | "12m" | "mtd" | "ytd";

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "12m", label: "Last 12 months" },
  { value: "mtd", label: "Month to date" },
  { value: "ytd", label: "Year to date" },
];

export interface DateRange {
  /** First day, inclusive. */
  from: string;
  /** Last day, inclusive. */
  to: string;
}

const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-30). */
export function isPlainDate(value: string): boolean {
  const match = PLAIN_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toUtcMs(value: string): number {
  const [y, m, d] = value.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The UTC calendar day of an instant. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return fromUtcMs(toUtcMs(day) + days * DAY_MS);
}

/** Inclusive day count: (2026-11-01, 2026-11-30) -> 30. */
export function daysInRange(range: DateRange): number {
  return Math.round((toUtcMs(range.to) - toUtcMs(range.from)) / DAY_MS) + 1;
}

/** The range a preset means, ending today (UTC). */
export function presetRange(preset: RangePreset, today: string): DateRange {
  switch (preset) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "12m":
      return { from: addDays(today, -364), to: today };
    case "mtd":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "ytd":
      return { from: `${today.slice(0, 5)}01-01`, to: today };
  }
}

/** The preset that produces exactly this range today, if any (to highlight it in the picker). */
export function matchPreset(range: DateRange, today: string): RangePreset | null {
  for (const { value } of RANGE_PRESETS) {
    const r = presetRange(value, today);
    if (r.from === range.from && r.to === range.to) return value;
  }
  return null;
}

export type RangeError = { field: "from" | "to"; message: string };

/**
 * Why a range can't be sent to the API, or null when it's fine. Mirrors the API's rules
 * (invalid_range, range_too_long) so the picker can say so before the request.
 */
export function validateRange(range: DateRange, maxDays: number = MAX_RANGE_DAYS): RangeError | null {
  if (!isPlainDate(range.from)) return { field: "from", message: "Enter a start date" };
  if (!isPlainDate(range.to)) return { field: "to", message: "Enter an end date" };
  if (range.from > range.to) return { field: "from", message: "The start date must be on or before the end date" };
  if (daysInRange(range) > maxDays) return { field: "from", message: `The range can be at most ${maxDays} days` };
  return null;
}

/** The previous range of the same length, for "vs. previous period" comparisons. */
export function previousRange(range: DateRange): DateRange {
  const days = daysInRange(range);
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

/**
 * A day range as the half-open instant bounds the list endpoints take
 * (`from` = at or after, `to` = before): from 00:00 UTC of the first day to 00:00 UTC after
 * the last. Either side may be empty.
 */
export function dayRangeToInstants(range: { from?: string; to?: string }): { from?: string; to?: string } {
  return {
    from: range.from && isPlainDate(range.from) ? `${range.from}T00:00:00Z` : undefined,
    to: range.to && isPlainDate(range.to) ? `${addDays(range.to, 1)}T00:00:00Z` : undefined,
  };
}

/** "2026-11" for an invoice run: the month before `today` (the last one that is over). */
export function previousMonth(today: string): string {
  const [y, m] = today.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const SHORT_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const SHORT_MONTH = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Nov 29" for chart axes (plain dates are UTC calendar days). */
export function formatShortDay(day: string): string {
  return isPlainDate(day) ? SHORT_DAY.format(new Date(`${day}T00:00:00Z`)) : day;
}

/** "Nov 2026" for a month bucket ("2026-11-01" or "2026-11"). */
export function formatShortMonth(value: string): string {
  const day = value.length === 7 ? `${value}-01` : value.slice(0, 10);
  return isPlainDate(day) ? SHORT_MONTH.format(new Date(`${day}T00:00:00Z`)) : value;
}
