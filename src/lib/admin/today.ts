"use client";

import { useSyncExternalStore } from "react";

import { utcDay } from "@/lib/admin/date-range";

const noop = () => () => {};

/**
 * Today's UTC date in the browser, or null during server rendering (Cache Components forbids
 * reading the clock while prerendering, and the server's "today" could differ anyway).
 */
export function useToday(): string | null {
  return useSyncExternalStore(noop, () => utcDay(new Date()), () => null);
}
