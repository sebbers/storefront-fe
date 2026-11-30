import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cart, cartItem } from "@/lib/shop/test-fixtures";
import type { CartOut } from "@/lib/shop/types";

import { jsonResponse, renderWithQuery } from "../../../test/utils";

import { CartView } from "./cart-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

type Handler = (request: Request) => Response | Promise<Response>;

function stubApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const handler = routes[`${request.method} ${url.pathname}`];
    if (!handler) throw new Error(`unexpected ${request.method} ${url.pathname}`);
    return handler(request);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const trialLine = cartItem({
  id: 2,
  price_id: 10,
  product_name: "BackupBuddy",
  product_slug: "backup-buddy",
  price_kind: "recurring",
  interval: "month",
  trial_days: 30,
  unit_amount_cents: 800,
  subtotal_cents: 0,
  line_total_cents: 0,
});

const discounted: CartOut = cart({
  items: [cartItem({ quantity: 2, subtotal_cents: 5800, discount_cents: 580, line_total_cents: 5220 }), trialLine],
  subtotal_cents: 5800,
  discount_cents: 580,
  total_cents: 5220,
  discount_code: "WELCOME10",
});

describe("<CartView />", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the API's subtotal, discount and total, and trial lines as free then the price", async () => {
    stubApi({ "GET /api/v1/cart": () => jsonResponse(discounted) });
    renderWithQuery(<CartView />);

    const summary = await screen.findByRole("region", { name: "Summary" });
    const row = (kind: string) => summary.querySelector(`[data-row="${kind}"]`) as HTMLElement;
    expect(within(row("subtotal")).getByText("$58.00")).toBeInTheDocument();
    expect(row("discount")).toHaveTextContent("Discount (WELCOME10)");
    expect(row("discount")).toHaveTextContent("−$5.80");
    expect(row("total")).toHaveTextContent("Total due today");
    expect(row("total")).toHaveTextContent("$52.20");

    expect(screen.getByText("Free for 30 days, then $8.00/mo")).toBeInTheDocument();
    expect(screen.getByText("$29.00 each")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check out" })).toHaveAttribute("href", "/checkout");
  });

  it("writes the recalculated cart after a quantity change", async () => {
    const one = cart();
    const two = cart({ items: [cartItem({ quantity: 2, subtotal_cents: 5800, line_total_cents: 5800 })], subtotal_cents: 5800, total_cents: 5800 });
    const fetchMock = stubApi({
      "GET /api/v1/cart": () => jsonResponse(one),
      "PATCH /api/v1/cart/items/1": async (request) => {
        expect(await request.json()).toEqual({ quantity: 2 });
        expect(request.headers.get("X-Requested-With")).toBe("storefront");
        return jsonResponse(two);
      },
    });
    renderWithQuery(<CartView />);
    await userEvent.click(await screen.findByRole("button", { name: "Increase quantity of TidyDesk" }));
    await waitFor(() => expect(screen.getByLabelText("Quantity of TidyDesk", { selector: "input" })).toHaveValue(2));
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(summary.querySelector('[data-row="total"]')).toHaveTextContent("$58.00");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("blocks checkout while an unavailable line is in the cart", async () => {
    stubApi({
      "GET /api/v1/cart": () => jsonResponse(cart({ items: [cartItem({ available: false, product_name: "Retro UI Kit" })], subtotal_cents: 0, total_cents: 0 })),
    });
    renderWithQuery(<CartView />);
    expect(await screen.findByRole("button", { name: "Check out" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Retro UI Kit is no longer available");
  });

  it("has an empty state and an error state", async () => {
    stubApi({ "GET /api/v1/cart": () => jsonResponse(cart({ items: [] })) });
    const { unmount } = renderWithQuery(<CartView />);
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
    unmount();

    stubApi({ "GET /api/v1/cart": () => jsonResponse({ error: { code: "internal", message: "Database unavailable" } }, 503) });
    renderWithQuery(<CartView />);
    expect(await screen.findByText("Database unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
