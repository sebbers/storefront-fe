/**
 * Date formatting. The API sends ISO 8601 timestamps (with offset) and plain dates
 * ("2026-11-29"). Plain dates are calendar days, not instants: they are formatted in UTC so
 * "2026-11-29" never shows as Nov 28 west of Greenwich.
 */

import { DEFAULT_LOCALE } from "@/lib/money";

export type DateInput = string | number | Date;
export type DateStyle = "date" | "datetime" | "time" | "month";

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toDate(value: DateInput): Date {
  if (value instanceof Date) return value;
  if (typeof value === "string" && PLAIN_DATE.test(value)) return new Date(`${value}T00:00:00Z`);
  return new Date(value);
}

export function isPlainDate(value: DateInput): boolean {
  return typeof value === "string" && PLAIN_DATE.test(value);
}

const STYLE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  date: { dateStyle: "medium" },
  datetime: { dateStyle: "medium", timeStyle: "short" },
  time: { timeStyle: "short" },
  month: { month: "long", year: "numeric" },
};

export interface FormatDateOptions {
  locale?: string;
  /** IANA zone; defaults to the runtime's zone (UTC for plain dates). */
  timeZone?: string;
}

/** "Nov 29, 2026" / "Nov 29, 2026, 3:04 PM" / "3:04 PM" / "November 2026". */
export function formatDate(value: DateInput, style: DateStyle = "date", options: FormatDateOptions = {}): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const timeZone = options.timeZone ?? (isPlainDate(value) ? "UTC" : undefined);
  return new Intl.DateTimeFormat(options.locale ?? DEFAULT_LOCALE, { ...STYLE_OPTIONS[style], timeZone }).format(date);
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

/** "3 days ago", "in 2 hours", "just now". `now` is explicit so it is testable and SSR-safe. */
export function formatRelative(value: DateInput, now: Date, locale = DEFAULT_LOCALE): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size || unit === "second") {
      return rtf.format(Math.round(seconds / size), unit);
    }
  }
  return "";
}

/** ISO string for a <time dateTime> attribute. */
export function toIso(value: DateInput): string {
  if (isPlainDate(value)) return value as string;
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}
