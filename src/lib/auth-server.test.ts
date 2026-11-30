// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = new Headers({ "x-tillset-pathname": "/account/orders?page=2" });
vi.mock("next/headers", () => ({ headers: async () => incoming }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  notFound: () => {
    throw new Error("notFound");
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));

const { requireAdmin, unwrapOrLogin } = await import("./auth-server");
const { ApiError } = await import("./errors");

const result = (status: number, body: unknown) => {
  const response = new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  return response.ok ? { data: body, response } : { error: body, response };
};

describe("unwrapOrLogin", () => {
  it("returns data on success", async () => {
    await expect(unwrapOrLogin(result(200, { items: [] }))).resolves.toEqual({ items: [] });
  });

  it("redirects a 401 to /login?next=<current path>", async () => {
    const promise = unwrapOrLogin(result(401, { error: { code: "not_authenticated", message: "Log in", field: null } }));
    await expect(promise).rejects.toBeInstanceOf(RedirectSignal);
    await expect(promise).rejects.toMatchObject({ url: "/login?next=%2Faccount%2Forders%3Fpage%3D2" });
  });

  it("throws other errors as ApiError", async () => {
    const promise = unwrapOrLogin(result(404, { error: { code: "not_found", message: "Not found", field: null } }));
    await expect(promise).rejects.toBeInstanceOf(ApiError);
  });
});

describe("requireAdmin", () => {
  afterEach(() => vi.unstubAllGlobals());

  function signedInAs(role: string) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ id: 1, email: "x@example.com", name: "X", role, email_verified: true, has_password: true, created_at: "2026-01-01T00:00:00Z" })),
    );
  }

  it("returns an admin", async () => {
    signedInAs("admin");
    await expect(requireAdmin()).resolves.toMatchObject({ role: "admin" });
  });

  it("calls forbidden() (403), not notFound(), for a signed-in customer", async () => {
    signedInAs("customer");
    await expect(requireAdmin()).rejects.toThrow("forbidden");
  });

  it("redirects a signed-out visitor to login", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code: "not_authenticated", message: "Log in", field: null } }, { status: 401 })));
    await expect(requireAdmin()).rejects.toBeInstanceOf(RedirectSignal);
  });
});
