// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const incoming = new Headers();
vi.mock("next/headers", () => ({ headers: async () => incoming }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

const { apiUrl, clientIp, serverApi } = await import("./server-api");

describe("clientIp", () => {
  it("prefers Fly-Client-IP, else the last X-Forwarded-For hop", () => {
    expect(clientIp(new Headers({ "fly-client-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 5.5.5.5" }))).toBe("5.5.5.5");
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("serverApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("calls API_URL directly and forwards cookies, UA, IP and the CSRF header", async () => {
    vi.stubEnv("API_URL", "http://api.internal:8000/");
    incoming.set("cookie", "sf_session=abc; sf_vid=vvvvvvvvvvvvvvvvvvvvvv");
    incoming.set("user-agent", "Mozilla/5.0 Test");
    incoming.set("fly-client-ip", "203.0.113.7");
    const fetchMock = vi.fn(async (_request: Request) => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    expect(apiUrl()).toBe("http://api.internal:8000");
    const api = await serverApi();
    await api.GET("/api/v1/auth/me", { fetch: fetchMock });

    const request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://api.internal:8000/api/v1/auth/me");
    expect(request.headers.get("cookie")).toBe("sf_session=abc; sf_vid=vvvvvvvvvvvvvvvvvvvvvv");
    expect(request.headers.get("user-agent")).toBe("Mozilla/5.0 Test");
    expect(request.headers.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(request.headers.get("x-requested-with")).toBe("storefront");
  });
});
