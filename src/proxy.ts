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
 * It also forwards the rendered path as x-tillset-pathname, which requireUser() uses to build
 * the ?next= of its redirect.
 */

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
  requestHeaders.set(PATHNAME_HEADER, `${pathname}${search}`);

  // Normally the request continues to the page, or to next.config's /api rewrite. But Next drops
  // a proxy's Set-Cookie on that external rewrite, so when an /api call arrives without a visitor
  // id (cookies cleared mid-visit) the proxy rewrites to the API itself, which keeps the cookie.
  const response =
    minted && isApiPath(pathname)
      ? NextResponse.rewrite(new URL(`${pathname}${search}`, apiOrigin()), { request: { headers: requestHeaders } })
      : NextResponse.next({ request: { headers: requestHeaders } });
  if (minted) setVisitorCookie(response, request, visitorId);
  return response;
}

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

/** Same variable and default as the rewrite in next.config.ts. */
function apiOrigin(): string {
  return process.env.API_URL ?? "http://localhost:8000";
}

export const config = {
  matcher: [
    // Everything except build assets, image optimisation, and files with an extension
    // (favicon.ico, robots.txt, images in /public). /api/* is included on purpose.
    "/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)",
  ],
};
