import { vi } from "vitest";

import { jsonResponse } from "../../../test/utils";

/** Test-only. One route: "METHOD /api/v1/path" (path params as written in the URL). */
export type FetchRoutes = Record<string, Response | ((request: Request) => Response | Promise<Response>)>;

/**
 * Stub global fetch with a table of routes, for component tests that go through the typed
 * clients. Unmatched requests fail loudly with a 599, so a test never silently hits nothing.
 * Returns the mock, whose calls hold the Request objects.
 */
export function stubFetch(routes: FetchRoutes) {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const request = input instanceof Request ? input : new Request(String(input));
    const url = new URL(request.url);
    const key = `${request.method} ${url.pathname}`;
    const route = routes[key];
    if (!route) return jsonResponse({ error: { code: "unmocked", message: `No mock for ${key}`, field: null } }, 599);
    return typeof route === "function" ? route(request) : route.clone();
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

/** The API's error body. */
export function apiError(status: number, code: string, message: string, field: string | null = null): Response {
  return jsonResponse({ error: { code, message, field } }, status);
}

export { jsonResponse };
