"use client";

import { useQuery } from "@tanstack/react-query";

import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";

/**
 * Client-side analytics: track(name, properties) queues an event; the queue is flushed to
 * POST /api/v1/events/batch every couple of seconds, when it fills up, and when the page is
 * hidden or unloaded. The visitor is identified by the sf_vid cookie, which src/proxy.ts
 * guarantees exists before any page renders.
 *
 * Why fetch(keepalive) and not navigator.sendBeacon: sendBeacon can't set request headers, and
 * the API rejects any POST without X-Requested-With (CSRF). keepalive fetch survives page unload
 * the same way and keeps the header. keepalive bodies are capped at 64 KB, so the unload flush
 * is split into chunks under that.
 *
 * page_view is tracked automatically on every route change by <PageViewTracker /> (in the root
 * providers): don't fire it by hand. `order_paid` is server-side only.
 */

export type EventName = Schema<"EventIn">["name"];
export type EventProperties = Record<string, unknown>;
type QueuedEvent = Schema<"EventIn">;

/** Matches the API: at most 50 events per batch, 4 KB of properties per event. */
export const MAX_BATCH = 50;
export const MAX_PROPERTIES_BYTES = 4096;
const FLUSH_DELAY_MS = 2000;
const KEEPALIVE_BUDGET_BYTES = 60_000;

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** Queue an event. Safe to call during SSR (it does nothing there). */
export function track(name: EventName, properties: EventProperties = {}): void {
  if (typeof window === "undefined") return;
  if (byteLength(properties) > MAX_PROPERTIES_BYTES) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[analytics] "${name}" properties exceed ${MAX_PROPERTIES_BYTES} bytes; event dropped`);
    }
    return;
  }
  listen();
  queue.push({ name, properties });
  if (queue.length >= MAX_BATCH) {
    void flush();
  } else if (!timer) {
    timer = setTimeout(() => void flush(), FLUSH_DELAY_MS);
  }
}

/** Split events into batches of at most MAX_BATCH events and `maxBytes` of JSON each. */
export function chunkEvents(events: QueuedEvent[], maxBytes = KEEPALIVE_BUDGET_BYTES): QueuedEvent[][] {
  const chunks: QueuedEvent[][] = [];
  let current: QueuedEvent[] = [];
  let size = 0;
  for (const event of events) {
    const eventSize = byteLength(event) + 1;
    if (current.length && (current.length >= MAX_BATCH || size + eventSize > maxBytes)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(event);
    size += eventSize;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

/**
 * Send everything queued. `keepalive` lets the requests outlive the page (used on hide/unload).
 * Failures are swallowed: analytics must never break the page.
 */
export async function flush({ keepalive = false }: { keepalive?: boolean } = {}): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!queue.length) return;
  const events = queue;
  queue = [];
  await Promise.all(
    chunkEvents(events).map((batch) =>
      api.POST("/api/v1/events/batch", { body: { events: batch }, keepalive }).catch(() => undefined),
    ),
  );
}

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const onHide = () => void flush({ keepalive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") onHide();
  });
  window.addEventListener("pagehide", onHide);
}

/** Test helper: drop queued events and timers. */
export function resetAnalyticsForTests(): void {
  queue = [];
  if (timer) clearTimeout(timer);
  timer = null;
}

export type Assignment = Schema<"Assignment">;

/**
 * The visitor's variant for an experiment: GET /api/v1/experiments/{key}/assignment. The first
 * call records the exposure; the answer is cached for the rest of the visit.
 *
 * `variant` is undefined while loading and null on error (unknown key, rate limited, offline).
 * Render the control in both cases, ideally behind a skeleton while loading so the page doesn't
 * flip:
 *
 *   const { variant } = useExperiment("pricing-page");
 *   if (variant === undefined) return <Skeleton ... />;
 *   return variant === "annual-first" ? <AnnualFirst /> : <Control />;
 */
export function useExperiment(key: string) {
  const query = useQuery({
    queryKey: queryKeys.experiment(key),
    queryFn: async () => unwrap(await api.GET("/api/v1/experiments/{key}/assignment", { params: { path: { key } } })),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const variant = query.isPending ? undefined : query.isError ? null : query.data.variant;
  return { variant, assignment: query.data, isLoading: query.isPending, error: query.error };
}
