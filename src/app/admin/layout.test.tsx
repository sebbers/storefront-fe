// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AdminLayout from "./layout";

const getCurrentUser = vi.fn();
vi.mock("@/lib/auth-server", () => ({
  getCurrentUser: () => getCurrentUser(),
  requireUser: async () => ({ id: 1 }),
  requireAdmin: async () => ({ id: 1 }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

/** The HTML sent before the session read finishes (the shell, with Suspense fallbacks). */
async function shellHtml(): Promise<string> {
  const stream = await renderToReadableStream(<AdminLayout params={Promise.resolve({})}>page</AdminLayout>);
  const reader = stream.getReader();
  const { value } = await reader.read();
  void reader.cancel();
  return new TextDecoder().decode(value);
}

/** The whole document once every boundary has resolved. */
async function fullHtml(): Promise<string> {
  const stream = await renderToReadableStream(<AdminLayout params={Promise.resolve({})}>page</AdminLayout>);
  await stream.allReady;
  return new Response(stream).text();
}

describe("AdminLayout", () => {
  beforeEach(() => {
    getCurrentUser.mockReset();
  });

  it("renders nothing admin-specific while the role is unknown", async () => {
    getCurrentUser.mockReturnValue(new Promise(() => {}));
    const html = await shellHtml();
    expect(html).not.toContain("<aside");
    expect(html).not.toContain(">Admin<");
  });

  it("shows the admin nav once the user is known to be an admin", async () => {
    getCurrentUser.mockResolvedValue({ role: "admin" });
    expect(await fullHtml()).toContain('aria-label="Admin"');
  });

  it("never shows the admin nav to a customer", async () => {
    getCurrentUser.mockResolvedValue({ role: "customer" });
    const html = await fullHtml();
    expect(html).not.toContain("<aside");
    expect(html).toContain("page");
  });
});
