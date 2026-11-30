import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, testQueryClient } from "../../test/utils";

import { fetchMe, useMe } from "./auth";
import { loginHref, safeNext } from "./redirects";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const user = {
  id: 1,
  email: "ada@example.com",
  name: "Ada",
  role: "admin",
  email_verified: true,
  has_password: true,
  created_at: "2026-01-01T00:00:00Z",
};

describe("fetchMe / useMe", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns null when signed out (401), not an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { code: "unauthorized", message: "Log in", field: null } }, 401)));
    await expect(fetchMe()).resolves.toBeNull();
  });

  it("throws for other failures", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { code: "boom", message: "Boom", field: null } }, 500)));
    await expect(fetchMe()).rejects.toMatchObject({ code: "boom", status: 500 });
  });

  it("exposes the user and role flags", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(user)));
    const client = testQueryClient();
    const { result } = renderHook(() => useMe(), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.isSignedIn).toBe(true));
    expect(result.current.user?.email).toBe("ada@example.com");
    expect(result.current.isAdmin).toBe(true);
  });
});

describe("safeNext / loginHref", () => {
  it.each([
    ["/account/orders", "/account/orders"],
    ["/admin?x=1", "/admin?x=1"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["https://evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/\t/evil.com", "/"],
    ["/\n/evil.com", "/"],
    ["/\r/evil.com", "/"],
    ["/ /evil.com", "/"],
    ["/\u0000/evil.com", "/"],
    ["/.//evil.com", "/"],
    ["/a/..//evil.com", "/"],
    ["/%2F%2Fevil.com", "/%2F%2Fevil.com"],
    ["/account/orders?page=2#top", "/account/orders?page=2#top"],
    ["", "/"],
    [null, "/"],
  ])("safeNext(%s) -> %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });

  it("builds login links", () => {
    expect(loginHref("/account/orders")).toBe("/login?next=%2Faccount%2Forders");
    expect(loginHref("/")).toBe("/login");
    expect(loginHref("//evil.com")).toBe("/login");
  });
});
