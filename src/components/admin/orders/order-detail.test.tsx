import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, renderWithQuery } from "../../../../test/utils";

import { adminKeys } from "@/lib/admin/keys";

import { OrderDetail } from "./order-detail";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const order = {
  id: 7,
  number: "SF-10042",
  kind: "checkout",
  status: "paid",
  currency: "USD",
  subtotal_cents: 5000,
  discount_cents: 0,
  tax_cents: 0,
  total_cents: 5000,
  item_count: 1,
  customer: { id: 3, email: "alice@example.com", name: "Alice" },
  created_at: "2026-11-29T10:00:00Z",
  paid_at: "2026-11-29T10:00:00Z",
  billing_address: null,
  tax_detail: null,
  subscription_id: null,
  items: [],
  payments: [],
  refunds: [],
  license_keys: [],
  timeline: [],
};

function refundSummary(pending: number) {
  return {
    order_id: 7,
    order_number: "SF-10042",
    order_status: "paid",
    currency: "USD",
    paid_cents: 5000,
    refunded_cents: 0,
    pending_cents: pending,
    remaining_cents: 5000 - pending,
  };
}

describe("OrderDetail refund dialog", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let pending = 0;
  let refundPosts: Request[];

  beforeEach(() => {
    pending = 0;
    refundPosts = [];
    fetchMock = vi.fn(async (req: Request) => {
      const path = new URL(req.url).pathname;
      if (req.method === "POST" && path === "/api/v1/admin/orders/7/refunds") {
        refundPosts.push(req.clone());
        // The provider times out, but the refund is now pending on the server.
        pending = 5000;
        return jsonResponse({ error: { code: "payment_provider_error", message: "The provider timed out. Try again.", field: null } }, 502);
      }
      if (path === "/api/v1/admin/orders/7/refunds") return jsonResponse(refundSummary(pending));
      if (path === "/api/v1/admin/orders/7") return jsonResponse(order);
      return jsonResponse({ error: { code: "not_found", message: "Not found", field: null } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  it("keeps the dialog mounted when a refetch makes the order non-refundable while it's open", async () => {
    const { client } = renderWithQuery(<OrderDetail orderId={7} />);
    await userEvent.click(await screen.findByRole("button", { name: "Refund" }));
    const dialog = await screen.findByRole("dialog", { name: "Refund order SF-10042" });
    await userEvent.click(within(dialog).getByRole("button", { name: /Refund the full remaining/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $50.00" }));
    expect(await within(dialog).findByText(/amount and reason are locked/)).toBeInTheDocument();

    // Something refreshes the order while the dialog is open: the full refund is now pending.
    await client.invalidateQueries({ queryKey: adminKeys.orders.detail(7) });
    await waitFor(() => expect(client.getQueryData(adminKeys.orders.refunds(7))).toMatchObject({ remaining_cents: 0 }));
    expect(screen.getByRole("dialog", { name: "Refund order SF-10042" })).toBeInTheDocument();

    // The retry is still the same request.
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $50.00" }));
    await waitFor(() => expect(refundPosts).toHaveLength(2));
    expect(refundPosts[1].headers.get("Idempotency-Key")).toBe(refundPosts[0].headers.get("Idempotency-Key"));

    // Once closed, there is nothing left to refund, so the button goes away.
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument());
  });
});
