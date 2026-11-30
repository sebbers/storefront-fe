import createClient from "openapi-fetch";

import type { components, paths } from "@sebbers/storefront-contracts";

/**
 * The only way client components call the backend. Types come from storefront-contracts, which is
 * generated from the API's OpenAPI schema: bump that dependency after an API change, and
 * TypeScript flags every caller that broke.
 *
 * Requests go to this app's own origin (/api/* is rewritten to API_URL in next.config.ts), so the
 * httpOnly sf_session cookie rides along and there is no CORS. Every request carries
 * X-Requested-With, which the API requires on mutations (CSRF).
 *
 * In server components use `serverApi()` from "@/lib/server-api" instead: it needs an absolute
 * URL and must forward the incoming cookies.
 *
 * Pair with `unwrap()` from "@/lib/errors" to get data-or-throw:
 *   const cart = unwrap(await api.GET("/api/v1/cart"));
 */
export const CSRF_HEADERS = { "X-Requested-With": "storefront" } as const;

export const api = createClient<paths>({
  // Same origin. Absolute in the browser so Request() never sees a relative URL.
  baseUrl: typeof window === "undefined" ? "" : window.location.origin,
  credentials: "same-origin",
  headers: CSRF_HEADERS,
  // Look fetch up per call (not once at import) so tests and MSW can intercept it.
  fetch: (input) => globalThis.fetch(input),
});

/** Shorthand for a schema type: Schema<"CartOut">. */
export type Schema<Name extends keyof components["schemas"]> = components["schemas"][Name];

/** The keyset page every list endpoint returns: { items, next_cursor }. */
export interface KeysetPage<T> {
  items: T[];
  next_cursor?: string | null;
}

/** For useInfiniteQuery: `getNextPageParam: nextCursor`. */
export function nextCursor<T>(page: KeysetPage<T>): string | undefined {
  return page.next_cursor ?? undefined;
}

/** Flatten useInfiniteQuery pages into one list. */
export function flattenPages<T>(pages: readonly KeysetPage<T>[] | undefined): T[] {
  return pages ? pages.flatMap((page) => page.items) : [];
}

/** A fresh Idempotency-Key for money-moving mutations (checkout, refunds, redeem). */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
