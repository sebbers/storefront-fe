import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import type { Schema } from "@/lib/api";
import { toApiError } from "@/lib/errors";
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
 * For server layouts and pages that need a session. Returns the user, or redirects to
 * /login?next=<current path>. The proxy already redirects when there is no sf_session cookie;
 * this catches a cookie that is present but expired or revoked. The API still enforces auth on
 * every call: this is for UX, not security.
 */
export async function requireUser(options: { next?: string } = {}): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(await loginRedirectPath(options.next));
  return user;
}

/**
 * Like requireUser, and the user must be an admin. A signed-in non-admin gets the 404 page:
 * the admin console doesn't advertise that it exists.
 */
export async function requireAdmin(options: { next?: string } = {}): Promise<User> {
  const user = await requireUser(options);
  if (user.role !== "admin") notFound();
  return user;
}
