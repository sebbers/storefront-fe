"use client";

import { useSyncExternalStore } from "react";

import { formatDate, formatRelative, toIso, type DateInput, type DateStyle } from "@/lib/dates";
import { cn } from "@/lib/utils";

/**
 * A shared minute clock for relative times: null on the server and during hydration, then the
 * current time, ticking once a minute while any relative <DateTime> is mounted.
 */
const clockListeners = new Set<() => void>();
let clockNow = 0;
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(callback: () => void): () => void {
  clockListeners.add(callback);
  if (!clockTimer) {
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      clockListeners.forEach((listener) => listener());
    }, 60_000);
  }
  return () => {
    clockListeners.delete(callback);
    if (!clockListeners.size && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

function clockSnapshot(): number {
  // Refresh at most once a minute so the snapshot is stable between renders.
  if (!clockNow || Date.now() - clockNow > 60_000) clockNow = Date.now();
  return clockNow;
}

type DateTimeProps = {
  value: DateInput | null | undefined;
  /** "date" (default), "datetime", "time", "month", or "relative" ("3 days ago"). */
  format?: DateStyle | "relative";
  /** Shown when value is null/undefined. */
  fallback?: React.ReactNode;
  className?: string;
};

/**
 * A timestamp in a <time> element, formatted in the viewer's locale and zone, with the full
 * date and time as a tooltip. The server and the browser can be in different zones, so the text
 * is allowed to differ at hydration. "relative" renders the absolute date first and switches to
 * "3 days ago" after mount, so it never reads the clock during prerendering.
 */
export function DateTime({ value, format = "date", fallback = "—", className }: DateTimeProps) {
  const nowMs = useSyncExternalStore(subscribeClock, clockSnapshot, () => null);
  const now = format === "relative" && nowMs !== null ? new Date(nowMs) : null;

  if (value === null || value === undefined || value === "") {
    return <span className={cn("text-muted-foreground", className)}>{fallback}</span>;
  }

  const text =
    format === "relative"
      ? now
        ? formatRelative(value, now)
        : formatDate(value, "date")
      : formatDate(value, format);

  return (
    <time
      dateTime={toIso(value)}
      title={formatDate(value, "datetime")}
      className={cn("tabular-nums", className)}
      suppressHydrationWarning
    >
      {text}
    </time>
  );
}
