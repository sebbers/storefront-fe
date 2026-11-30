import { render, screen } from "@testing-library/react";
import { HTTPAccessFallbackBoundary } from "next/dist/client/components/http-access-fallback/error-boundary";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AdminForbidden from "@/app/admin/forbidden";
import { RequireUser } from "@/components/layout/require-user";

import { AdminGate } from "./admin-gate";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-tillset-pathname": "/admin/orders" }) }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

/** Rethrows, on the client, what the server component threw (as the RSC payload does). */
function Rethrow({ error }: { error: unknown }): never {
  throw error;
}

/**
 * Renders a gate the way Next does: the async server component runs first (the real
 * requireAdmin() and next/navigation's forbidden(); only the API's /auth/me is stubbed), and its
 * result, or the error it threw, lands under the boundary Next puts around src/app/admin
 * (HTTPAccessFallbackBoundary with forbidden.tsx). jsdom can't render async components itself.
 */
async function renderGate(gate: (children: React.ReactNode) => Promise<React.ReactNode>) {
  let node: React.ReactNode;
  try {
    node = await gate(<p>Orders table</p>);
  } catch (error) {
    node = <Rethrow error={error} />;
  }
  return render(<HTTPAccessFallbackBoundary forbidden={<AdminForbidden />}>{node}</HTTPAccessFallbackBoundary>);
}

function signedInAs(role: string) {
  const user = {
    id: 1,
    email: "x@example.com",
    name: "X",
    role,
    email_verified: true,
    has_password: true,
    created_at: "2026-01-01T00:00:00Z",
  };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(user)));
}

const gates = {
  AdminGate: (children: React.ReactNode) => AdminGate({ children }),
  "RequireUser admin": (children: React.ReactNode) => RequireUser({ children, admin: true }),
};

describe.each(Object.entries(gates))("%s", (_name, gate) => {
  beforeEach(() => {
    // next.config.ts's experimental.authInterrupts defines this at build time; forbidden() needs it.
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    // React logs the error the boundary catches.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("renders the page for an admin", async () => {
    signedInAs("admin");
    await renderGate(gate);
    expect(screen.getByText("Orders table")).toBeInTheDocument();
  });

  it("renders forbidden.tsx (the 403 page, noindex) instead of the page for a signed-in customer", async () => {
    signedInAs("customer");
    await renderGate(gate);
    expect(screen.getByRole("heading", { name: /don.t have access to the admin console/i })).toBeInTheDocument();
    expect(screen.getByText("Error 403")).toBeInTheDocument();
    expect(screen.queryByText("Orders table")).not.toBeInTheDocument();
    // React hoists the boundary's <meta> into <head>.
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  });
});
