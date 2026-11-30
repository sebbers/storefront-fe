import { NextResponse, type NextRequest } from "next/server";

import { PATHNAME_HEADER, SESSION_COOKIE } from "@/lib/constants";
import { isValidVisitorId, newVisitorId, VISITOR_COOKIE, VISITOR_COOKIE_MAX_AGE } from "@/lib/visitor";

/**
 * Next 16 "proxy" (the renamed middleware). Runs before every page render and every /api/*
 * request that the rewrite forwards to FastAPI. Two jobs:
 *
 * 1. Make sure the sf_vid visitor cookie exists BEFORE anything renders or calls the API. When
 *    it is missing (or malformed) a new id is minted, added to the *request* (so server
 *    components and the /api rewrite already carry it) and set on the *response* (so the
 *    browser keeps the same id). The API relies on this: a first page view calls /events and
 *    /experiments/{key}/assignment in parallel, and two minted ids would split the visitor.
 *
 * 2. Optimistic auth redirect: /account/* and /admin/* without an sf_session cookie go to
 *    /login?next=<path>. This only checks the cookie exists; requireUser()/requireAdmin() in
 *    the layouts check it is valid, and the API enforces auth and roles on every call.
 *
 * 3. Forward /api/* to the API (API_URL) at *runtime*. The /api rewrite in next.config.ts is
 *    baked in by `next build` (with whatever API_URL the build saw), so a Docker image built
 *    without API_URL would proxy browser calls to localhost:8000. Doing the rewrite here reads
 *    process.env.API_URL when the server runs, like serverApi() does. The next.config rewrite
 *    stays only as a fallback; the matcher below makes sure every /api path reaches the proxy.
 *
 * It also forwards the rendered path as x-tillset-pathname, which requireUser() uses to build
 * the ?next= of its redirect.
 *
 * Before any of that: www.tillset.com redirects (301) to the apex, since the session, cart and
 * OAuth cookies are host-only, and /healthz (for the Fly health check) passes straight through
 * without a visitor cookie.
 */

export const CANONICAL_HOST = "tillset.com";
const WWW_HOST = `www.${CANONICAL_HOST}`;
export const HEALTH_PATH = "/healthz";

/** The request's host name, lowercased, without a port. */
function requestHost(request: NextRequest): string {
  return (request.headers.get("host") ?? request.nextUrl.host).toLowerCase().replace(/:\d+$/, "");
}

const PROTECTED_PREFIXES = ["/account", "/admin"];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isSecure(request: NextRequest): boolean {
  return request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

function setVisitorCookie(response: NextResponse, request: NextRequest, id: string): void {
  response.cookies.set({
    name: VISITOR_COOKIE,
    value: id,
    path: "/",
    maxAge: VISITOR_COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
    secure: isSecure(request),
  });
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  if (pathname === HEALTH_PATH) return NextResponse.next();

  if (requestHost(request) === WWW_HOST) {
    return NextResponse.redirect(`https://${CANONICAL_HOST}${pathname}${search}`, 301);
  }

  const existing = request.cookies.get(VISITOR_COOKIE)?.value;
  const visitorId = isValidVisitorId(existing) ? existing : newVisitorId();
  const minted = visitorId !== existing;

  if (isProtectedPath(pathname) && !request.cookies.get(SESSION_COOKIE)?.value) {
    const login = new URL("/login", request.url);
    login.search = "";
    login.searchParams.set("next", `${pathname}${search}`);
    const response = NextResponse.redirect(login);
    if (minted) setVisitorCookie(response, request, visitorId);
    return response;
  }

  // RequestCookies.set rewrites the request's Cookie header, which the copy below carries on.
  if (minted) request.cookies.set(VISITOR_COOKIE, visitorId);
  const requestHeaders = new Headers(request.headers);

  // /api/*: rewrite to the API here, at runtime (see 3. above). This also keeps a freshly minted
  // sf_vid Set-Cookie, which Next would drop on next.config's external rewrite.
  if (isApiPath(pathname)) {
    const response = NextResponse.rewrite(apiUrl(pathname, search), { request: { headers: requestHeaders } });
    if (minted) setVisitorCookie(response, request, visitorId);
    return response;
  }

  requestHeaders.set(PATHNAME_HEADER, `${pathname}${search}`);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (minted) setVisitorCookie(response, request, visitorId);
  return response;
}

export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

/** The API URL for a proxied /api request, read from API_URL when the server runs. */
export function apiUrl(pathname: string, search = ""): URL {
  return new URL(`${pathname}${search}`, apiOrigin());
}

/** Same variable and default as serverApi() and the fallback rewrite in next.config.ts. */
function apiOrigin(): string {
  return process.env.API_URL ?? "http://localhost:8000";
}

export const config = {
  matcher: [
    // Everything except build assets, image optimisation, and files with an extension
    // (favicon.ico, robots.txt, images in /public). /api/* is included on purpose.
    "/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)",
    // Every /api path, including ones that look like files (/api/v1/.../invoice.pdf), so none
    // falls through to the build-time rewrite.
    "/api/:path*",
  ],
};
