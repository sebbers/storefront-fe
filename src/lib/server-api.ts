import "server-only";

import { headers } from "next/headers";
import { connection } from "next/server";
import createClient from "openapi-fetch";

import type { paths } from "@sebbers/storefront-contracts";

import { CSRF_HEADERS } from "@/lib/api";

/** Where FastAPI runs, as seen from this Next server. Same variable as the /api rewrite. */
export function apiUrl(): string {
  return (process.env.API_URL ?? "http://localhost:8000").replace(/\/$/, "");
}

/**
 * A typed API client for Server Components, Server Functions and Route Handlers, bound to the
 * current request. It calls API_URL directly (absolute URL, no trip through the /api rewrite)
 * and forwards:
 *
 * - `cookie`: the session (sf_session), the guest cart (sf_cart) and the visitor id (sf_vid).
 *   src/proxy.ts has already minted sf_vid into the request when the browser had none, so the
 *   API sees the same visitor id the browser will keep.
 * - `user-agent` and the client IP (as X-Forwarded-For), so sessions, audit rows and rate
 *   limits see the real visitor rather than this server.
 * - `X-Requested-With`, so mutations from Server Functions pass the API's CSRF check.
 *
 * It reads request headers, so (with Cache Components) the component calling it must sit
 * inside a <Suspense> boundary, and it can't be used inside "use cache". For public data you
 * want cached (catalog pages), use `publicApi` instead.
 *
 * Note: Set-Cookie headers on the API's response are NOT passed back to the browser. Anything
 * that logs in, logs out or creates a guest cart must run in the browser through `api`.
 */
export async function serverApi() {
  const incoming = await headers();
  // Everything below is request-time work. Without this, Next's runtime prefetch pass runs the
  // fetch and trips on Date.now() inside Node's fetch ("blocking-prerender-current-time").
  await connection();
  const forwarded: Record<string, string> = { ...CSRF_HEADERS };

  const cookie = incoming.get("cookie");
  if (cookie) forwarded.cookie = cookie;

  const userAgent = incoming.get("user-agent");
  if (userAgent) forwarded["user-agent"] = userAgent;

  const ip = clientIp(incoming);
  if (ip) forwarded["x-forwarded-for"] = ip;

  const requestId = incoming.get("x-request-id");
  if (requestId) forwarded["x-request-id"] = requestId;

  return createClient<paths>({ baseUrl: apiUrl(), headers: forwarded, cache: "no-store" });
}

/**
 * A typed client for public, cookie-less reads (catalog, categories). Safe inside "use cache"
 * because it reads nothing from the request. Never use it for anything user-specific.
 */
export const publicApi = createClient<paths>({ baseUrl: apiUrl(), headers: CSRF_HEADERS });

/**
 * The visitor's IP as our edge saw it: Fly-Client-IP on Fly, else the last X-Forwarded-For entry
 * (the one our own proxy appended; earlier entries are client claims). Mirrors the API's rule.
 */
export function clientIp(incoming: Headers): string | null {
  const fly = incoming.get("fly-client-ip")?.trim();
  if (fly) return fly;
  const parts = (incoming.get("x-forwarded-for") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.at(-1) ?? null;
}
