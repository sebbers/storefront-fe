import "server-only";

import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import type { Schema } from "@/lib/api";
import { toApiError, unwrap, type FetchResult } from "@/lib/errors";
import { loginHref } from "@/lib/redirects";
import { PATHNAME_HEADER } from "@/lib/constants";
import { serverApi } from "@/lib/server-api";

export type User = Schema<"UserOut">;

/**
 * The signed-in user for this request, or null. Deduplicated per request (React cache), so a
 * layout and a page can both call it for one API round trip. Reads request headers: call it
 * inside a <Suspense> boundary (Cache Components).
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const api = await serverApi();
  const result = await api.GET("/api/v1/auth/me");
  if (result.response.status === 401) return null;
  if (result.error !== undefined || !result.data) throw toApiError(result.error, result.response);
  return result.data;
});

/** /login?next=<the path being rendered>, using the header src/proxy.ts sets. */
export async function loginRedirectPath(next?: string): Promise<string> {
  return loginHref(next ?? (await headers()).get(PATHNAME_HEADER));
}

/**
 * unwrap() for server components on signed-in pages: a 401 (the session expired or was revoked
 * since the page started) redirects to /login?next=<current path> instead of throwing into the
 * error boundary. Other errors throw an ApiError as usual.
 *
 *   const page = await unwrapOrLogin(await api.GET("/api/v1/account/orders"));
 */
export async function unwrapOrLogin<T>(result: FetchResult<T>, options: { next?: string } = {}): Promise<T> {
  if (result.response.status === 401) redirect(await loginRedirectPath(options.next));
  return unwrap(result);
}

/**
 * For server pages and data components that need a session. Returns the user, or redirects to
 * /login?next=<current path>. The proxy already redirects when there is no sf_session cookie;
 * this catches a cookie that is present but expired or revoked. The API still enforces auth on
 * every call: this is for UX, not security.
 *
 * Call it at the top of every protected page (it is React-cached: one /auth/me per request), not
 * only in the layout: layouts don't re-render on client-side navigation, so a layout check alone
 * misses a session that expired while the user was clicking around.
 */
export async function requireUser(options: { next?: string } = {}): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(await loginRedirectPath(options.next));
  return user;
}

/**
 * Like requireUser, and the user must be an admin. A signed-in non-admin gets forbidden(): the
 * nearest forbidden.tsx (src/app/admin/forbidden.tsx), marked noindex (needs `authInterrupts` in
 * next.config.ts). With Cache Components this runs after the shell is sent, so the HTTP status
 * stays 200; a 403 status needs a check before streaming. It throws: don't wrap it in try/catch.
 */
export async function requireAdmin(options: { next?: string } = {}): Promise<User> {
  const user = await requireUser(options);
  if (user.role !== "admin") forbidden();
  return user;
}
