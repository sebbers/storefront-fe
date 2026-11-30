// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";

import { isValidVisitorId, newVisitorId, readVisitorId } from "@/lib/visitor";

import { isApiPath, isProtectedPath, proxy } from "./proxy";

function request(path: string, cookies: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const cookie = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    headers: { ...(cookie ? { cookie } : {}), ...headers },
  });
}

/** Request headers the proxy forwards upstream (NextResponse.next({ request: { headers } })). */
function forwardedHeader(response: Response, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

describe("visitor ids", () => {
  it("mints ids matching the API's contract", () => {
    const ids = new Set(Array.from({ length: 200 }, newVisitorId));
    expect(ids.size).toBe(200);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
      expect(id).toHaveLength(22);
    }
  });

  it("validates like the API", () => {
    expect(isValidVisitorId("abcdefghijklmnop")).toBe(true);
    expect(isValidVisitorId("short")).toBe(false);
    expect(isValidVisitorId("has spaces in it ok")).toBe(false);
    expect(isValidVisitorId(undefined)).toBe(false);
  });

  it("reads the id from a cookie string", () => {
    expect(readVisitorId("a=1; sf_vid=abcdefghijklmnopqrstuv; b=2")).toBe("abcdefghijklmnopqrstuv");
    expect(readVisitorId("sf_vid=bad")).toBeNull();
    expect(readVisitorId("")).toBeNull();
  });
});

describe("proxy: sf_vid", () => {
  it("mints sf_vid on the response and the forwarded request when missing", () => {
    const response = proxy(request("/"));
    const setCookie = response.headers.get("set-cookie") ?? "";
    const match = /sf_vid=([A-Za-z0-9_-]+)/.exec(setCookie);
    expect(match).not.toBeNull();
    const id = match![1];
    expect(setCookie).toMatch(/Path=\//);
    expect(setCookie).toMatch(/Max-Age=31536000/);
    expect(setCookie).toMatch(/SameSite=lax/i);
    expect(setCookie).not.toMatch(/HttpOnly/i);
    // Server components and the /api rewrite see the same id the browser keeps.
    expect(forwardedHeader(response, "cookie")).toContain(`sf_vid=${id}`);
  });

  it("keeps an existing valid sf_vid and sets nothing", () => {
    const id = newVisitorId();
    const response = proxy(request("/p/thing", { sf_vid: id, sf_cart: "cart123" }));
    expect(response.headers.get("set-cookie")).toBeNull();
    const forwarded = forwardedHeader(response, "cookie") ?? "";
    expect(forwarded).toContain(`sf_vid=${id}`);
    expect(forwarded).toContain("sf_cart=cart123");
  });

  it("replaces a malformed sf_vid", () => {
    const response = proxy(request("/", { sf_vid: "bad" }));
    expect(response.headers.get("set-cookie")).toMatch(/sf_vid=[A-Za-z0-9_-]{22}/);
  });

  it("mints for /api calls too, rewriting to the API itself so the browser keeps the id", () => {
    const response = proxy(request("/api/v1/experiments/pricing/assignment?x=1"));
    const id = /sf_vid=([A-Za-z0-9_-]+)/.exec(response.headers.get("set-cookie") ?? "")?.[1];
    expect(id).toBeTruthy();
    expect(forwardedHeader(response, "cookie")).toContain(`sf_vid=${id}`);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost:8000/api/v1/experiments/pricing/assignment?x=1");
  });

  it("rewrites /api calls with a visitor id to the API, without setting a cookie", () => {
    const response = proxy(request("/api/v1/cart", { sf_vid: newVisitorId() }));
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost:8000/api/v1/cart");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("marks the cookie Secure behind an https edge", () => {
    const response = proxy(request("/", {}, { "x-forwarded-proto": "https" }));
    expect(response.headers.get("set-cookie")).toMatch(/Secure/i);
  });

  it("forwards the rendered path for requireUser's ?next=", () => {
    const response = proxy(request("/account/orders?page=2", { sf_session: "s", sf_vid: newVisitorId() }));
    expect(forwardedHeader(response, "x-tillset-pathname")).toBe("/account/orders?page=2");
  });
});

describe("proxy: /api forwarding", () => {
  const original = process.env.API_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.API_URL;
    else process.env.API_URL = original;
  });

  it("reads API_URL at runtime, not build time", () => {
    process.env.API_URL = "https://api.tillset.com";
    const response = proxy(request("/api/v1/auth/login", { sf_vid: newVisitorId() }));
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://api.tillset.com/api/v1/auth/login");
  });

  it("forwards file-like /api paths too", () => {
    process.env.API_URL = "https://api.tillset.com";
    const response = proxy(request("/api/v1/account/invoices/7/invoice.pdf?dl=1", { sf_vid: newVisitorId() }));
    expect(response.headers.get("x-middleware-rewrite")).toBe("https://api.tillset.com/api/v1/account/invoices/7/invoice.pdf?dl=1");
  });

  it("does not leak the pathname header to the API", () => {
    const response = proxy(request("/api/v1/cart", { sf_vid: newVisitorId() }));
    expect(forwardedHeader(response, "x-tillset-pathname")).toBeNull();
  });

  it("matches every /api path in the proxy matcher", async () => {
    const { config } = await import("./proxy");
    expect(config.matcher).toContain("/api/:path*");
  });

  it("does not treat look-alike paths as API calls", () => {
    expect(isApiPath("/apiary")).toBe(false);
    expect(isApiPath("/api")).toBe(true);
  });
});

describe("proxy: auth redirect", () => {
  it.each(["/account", "/account/orders/SF-1001", "/admin", "/admin/orders"])("redirects %s without a session", (path) => {
    const response = proxy(request(path));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe(path);
    // The visitor cookie is still set on the redirect.
    expect(response.headers.get("set-cookie")).toMatch(/sf_vid=/);
  });

  it("keeps the query string in next", () => {
    const response = proxy(request("/admin/orders?status=paid"));
    expect(new URL(response.headers.get("location")!).searchParams.get("next")).toBe("/admin/orders?status=paid");
  });

  it("lets requests with a session cookie through", () => {
    const response = proxy(request("/admin", { sf_session: "token" }));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not protect look-alike paths", () => {
    expect(isProtectedPath("/accounts")).toBe(false);
    expect(isProtectedPath("/administrator")).toBe(false);
    expect(isProtectedPath("/account")).toBe(true);
    expect(isProtectedPath("/admin/x")).toBe(true);
    expect(proxy(request("/login")).headers.get("location")).toBeNull();
  });
});

describe("proxy: www redirect", () => {
  it("sends www.tillset.com to the apex with a 301, keeping the path and query", () => {
    const response = proxy(request("/p/widget?ref=x", {}, { host: "www.tillset.com" }));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://tillset.com/p/widget?ref=x");
    // No cookie on the www host: it would be host-only and never reach the apex.
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("matches the host case-insensitively and with a port, and redirects /api too", () => {
    const response = proxy(request("/api/v1/cart", {}, { host: "WWW.Tillset.com:443" }));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://tillset.com/api/v1/cart");
  });

  it("leaves the apex and other hosts alone", () => {
    expect(proxy(request("/", {}, { host: "tillset.com" })).status).toBe(200);
    expect(proxy(request("/", {}, { host: "tillset-web.fly.dev" })).headers.get("location")).toBeNull();
  });
});

describe("proxy: /healthz", () => {
  it("passes the health check through without a visitor cookie or a redirect", () => {
    const response = proxy(request("/healthz", {}, { host: "www.tillset.com" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
