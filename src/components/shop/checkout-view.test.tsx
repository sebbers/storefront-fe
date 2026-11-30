import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { attemptKey, clearAttempt, pendingAttemptOrder, rememberAttemptOrder } from "@/lib/shop/checkout-attempt";
import { cart, cartItem } from "@/lib/shop/test-fixtures";

import { jsonResponse, renderWithQuery } from "../../../test/utils";

import { CheckoutView } from "./checkout-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const address = { line1: "1 Main St", line2: "", city: "Austin", region: "TX", postal_code: "78701", country: "US" };

function stubApi(body: ReturnType<typeof cart>, orderStatus?: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api/v1/cart") return jsonResponse(body);
      if (orderStatus && path === "/api/v1/checkout/orders/SF-10042") {
        return jsonResponse({ number: "SF-10042", status: orderStatus, total_cents: 4900, currency: "USD", paid_at: null });
      }
      if (path === "/api/v1/checkout/quote") return jsonResponse({ error: { code: "not_found", message: "x" } }, 404);
      if (path === "/api/v1/events/batch") return jsonResponse({ accepted: 1 }, 202);
      throw new Error(`unexpected ${path}`);
    }),
  );
}

describe("<CheckoutView />", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearAttempt();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("offers to resume the order this tab created when the cart is already converted", async () => {
    rememberAttemptOrder(attemptKey("fp"), "SF-10042", address);
    stubApi(cart({ items: [], item_count: 0 }), "pending");
    renderWithQuery(<CheckoutView />);
    const link = await screen.findByRole("link", { name: "Resume payment for order SF-10042" });
    expect(link).toHaveAttribute("href", "/checkout?retry=SF-10042");
    expect(screen.getByText("Order SF-10042 is waiting for payment")).toBeInTheDocument();
  });

  it("says the payment was declined, not that it's waiting, when the stored order failed", async () => {
    rememberAttemptOrder(attemptKey("fp"), "SF-10042", address);
    stubApi(cart({ items: [], item_count: 0 }), "failed");
    renderWithQuery(<CheckoutView />);
    expect(await screen.findByText("The payment for order SF-10042 didn't go through")).toBeInTheDocument();
    expect(screen.queryByText(/is waiting for payment/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try the payment for order SF-10042 again" })).toHaveAttribute(
      "href",
      "/checkout?retry=SF-10042",
    );
  });

  it("shows the plain empty state, and ends the attempt, once the stored order was paid", async () => {
    rememberAttemptOrder(attemptKey("fp"), "SF-10042", address);
    stubApi(cart({ items: [], item_count: 0 }), "paid");
    renderWithQuery(<CheckoutView />);
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
    expect(screen.queryByText(/is waiting for payment/)).not.toBeInTheDocument();
    expect(pendingAttemptOrder()).toBeNull();
  });

  it("shows the plain empty state when there is no pending order", async () => {
    stubApi(cart({ items: [], item_count: 0 }));
    renderWithQuery(<CheckoutView />);
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Resume payment/ })).not.toBeInTheDocument();
  });

  it("starts the form from the address draft saved in this tab", async () => {
    window.sessionStorage.setItem("tillset:checkout-address", JSON.stringify(address));
    stubApi(cart({ items: [cartItem()] }));
    renderWithQuery(<CheckoutView />);
    expect(await screen.findByDisplayValue("1 Main St")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Austin")).toBeInTheDocument();
    // the draft isn't overwritten by an empty form on mount
    expect(JSON.parse(window.sessionStorage.getItem("tillset:checkout-address") ?? "{}")).toMatchObject({ line1: "1 Main St" });
  });
});
