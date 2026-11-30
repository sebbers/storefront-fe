import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, renderWithQuery, testQueryClient } from "../../../../test/utils";

import { ApiError } from "@/lib/errors";

import { classifyRefundFailure, RefundDialog } from "./refund-dialog";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const summary = { currency: "USD", paid_cents: 10511, refunded_cents: 2000, pending_cents: 500, remaining_cents: 8011 };

function refundBody(amount: number) {
  return {
    id: 1,
    order_id: 7,
    payment_id: 3,
    amount_cents: amount,
    currency: "USD",
    reason: "",
    status: "succeeded",
    provider_refund_id: "re_1",
    failure_message: null,
    created_by: 1,
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:00Z",
  };
}

async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Refund" }));
  return screen.findByRole("dialog", { name: "Refund order SF-10042" });
}

describe("RefundDialog", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("shows paid, refunded (with pending) and the remaining refundable amount", async () => {
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} />);
    const dialog = await openDialog();
    expect(within(dialog).getByTestId("remaining-refundable")).toHaveTextContent("$80.11");
    expect(dialog).toHaveTextContent("$105.11");
    expect(dialog).toHaveTextContent("$25.00");
    expect(dialog).toHaveTextContent("incl. pending");
  });

  it("is disabled when nothing is left to refund", () => {
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={{ ...summary, remaining_cents: 0 }} />);
    expect(screen.getByRole("button", { name: "Refund" })).toBeDisabled();
  });

  it("validates the amount before sending anything", async () => {
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} />);
    const dialog = await openDialog();
    const amount = within(dialog).getByLabelText("Amount (USD)");
    const submit = within(dialog).getByRole("button", { name: /^Refund$/ });

    await userEvent.click(submit);
    expect(await within(dialog).findByText("Enter an amount")).toBeInTheDocument();

    await userEvent.type(amount, "80.12");
    await userEvent.click(submit);
    expect(await within(dialog).findByText("At most $80.11 can still be refunded")).toBeInTheDocument();
    expect(amount).toHaveAttribute("aria-invalid", "true");

    await userEvent.clear(amount);
    await userEvent.type(amount, "0");
    expect(await within(dialog).findByText("The refund must be more than 0")).toBeInTheDocument();

    await userEvent.clear(amount);
    await userEvent.type(amount, "1.234");
    expect(await within(dialog).findByText(/at most 2 decimals/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("previews what remains, and fills the full remaining amount", async () => {
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} />);
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "30");
    expect(dialog).toHaveTextContent("$50.11 will remain refundable after this refund.");
    expect(within(dialog).getByRole("button", { name: "Refund $30.00" })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: /Refund the full remaining/ }));
    expect(within(dialog).getByLabelText("Amount (USD)")).toHaveValue("80.11");
    expect(dialog).toHaveTextContent("$0.00 will remain refundable");
  });

  it("sends integer cents with one Idempotency-Key per dialog session, reused on retry", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "payment_provider_error", message: "The provider timed out. Try again.", field: null } }, 502))
      .mockResolvedValueOnce(jsonResponse(refundBody(1250), 201))
      .mockResolvedValueOnce(jsonResponse(refundBody(100), 201));
    const onRefunded = vi.fn();
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} onRefunded={onRefunded} />);

    let dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "12.50");
    await userEvent.type(within(dialog).getByLabelText("Reason"), "Duplicate purchase");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    expect(await within(dialog).findByText("The provider timed out. Try again.")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledTimes(1));

    const [first, second] = fetchMock.mock.calls.map(([req]) => req as Request);
    expect(first.method).toBe("POST");
    expect(new URL(first.url).pathname).toBe("/api/v1/admin/orders/7/refunds");
    expect(await first.clone().json()).toEqual({ amount_cents: 1250, reason: "Duplicate purchase" });
    const key = first.headers.get("Idempotency-Key");
    expect(key).toBeTruthy();
    expect(second.headers.get("Idempotency-Key")).toBe(key);
    expect(first.headers.get("X-Requested-With")).toBe("storefront");

    // A new dialog session gets a new key.
    dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "1");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $1.00" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledTimes(2));
    const third = fetchMock.mock.calls[2][0] as Request;
    expect(third.headers.get("Idempotency-Key")).not.toBe(key);
  });

  it("shows an API error naming the amount next to the amount field", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { code: "refund_exceeds_remaining", message: "Only $10.00 is left to refund", field: "amount_cents" } }, 422),
    );
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} />);
    const dialog = await openDialog();
    const amount = within(dialog).getByLabelText("Amount (USD)");
    await userEvent.type(amount, "20");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $20.00" }));
    expect(await within(dialog).findByText("Only $10.00 is left to refund")).toBeInTheDocument();
    expect(amount).toHaveAccessibleDescription(expect.stringContaining("Only $10.00 is left to refund"));
  });

  it("refuses a decimal comma instead of refunding 100x", async () => {
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={{ ...summary, remaining_cents: 500000 }} />);
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "12,50");
    await userEvent.click(within(dialog).getByRole("button", { name: /^Refund$/ }));
    expect(await within(dialog).findByText("Use a point for decimals, like 12.50")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("can't be closed while the refund request is in flight", async () => {
    let resolve: (response: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));
    const onRefunded = vi.fn();
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} onRefunded={onRefunded} />);
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "5");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $5.00" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const close = within(dialog).getByRole("button", { name: /^Close/ });
    await waitFor(() => expect(close).toBeDisabled());
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Refund order SF-10042" })).toBeInTheDocument();

    resolve(jsonResponse(refundBody(500), 201));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("locks the amount and reason after an ambiguous provider error, so the retry is identical", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "payment_provider_error",
            message: "The provider timed out. Try again.",
            field: null,
          },
        },
        502,
      ),
    );
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} />);
    const dialog = await openDialog();
    const amount = within(dialog).getByLabelText("Amount (USD)");
    await userEvent.type(amount, "12.50");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    expect(await within(dialog).findByText(/amount and reason are locked/)).toBeInTheDocument();
    expect(amount).toHaveAttribute("readonly");
    expect(within(dialog).getByLabelText("Reason")).toHaveAttribute("readonly");
    expect(within(dialog).getByRole("button", { name: /Refund the full remaining/ })).toBeDisabled();
  });

  it("still sends the locked retry, with the same key and amount, after the summary shrinks", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "payment_provider_error", message: "The provider timed out. Try again.", field: null } }, 502))
      .mockResolvedValueOnce(jsonResponse(refundBody(8011), 201));
    const onRefunded = vi.fn();
    const { rerender, client } = renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} onRefunded={onRefunded} />);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: /Refund the full remaining/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $80.11" }));
    expect(await within(dialog).findByText(/amount and reason are locked/)).toBeInTheDocument();

    // A refetch while the outcome is unknown counts the attempt as pending.
    rerender(
      <QueryClientProvider client={client}>
        <RefundDialog
          orderId={7}
          orderNumber="SF-10042"
          summary={{ ...summary, pending_cents: summary.pending_cents + 8011, remaining_cents: 0 }}
          onRefunded={onRefunded}
        />
      </QueryClientProvider>,
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $80.11" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledTimes(1));
    const [first, second] = fetchMock.mock.calls.map(([req]) => req as Request);
    expect(second.headers.get("Idempotency-Key")).toBe(first.headers.get("Idempotency-Key"));
    expect(await second.clone().json()).toEqual(await first.clone().json());
  });

  it("refreshes the summary only once the outcome is known", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "payment_provider_error", message: "The provider timed out. Try again.", field: null } }, 502))
      .mockResolvedValueOnce(jsonResponse(refundBody(1250), 201));
    const client = testQueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} onRefunded={vi.fn()} />, { client });
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText("Amount (USD)"), "12.50");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    expect(await within(dialog).findByText(/amount and reason are locked/)).toBeInTheDocument();
    expect(invalidate).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "orders", "detail", 7] }));
  });

  it.each([
    ["refund_failed", "The card issuer declined the refund."],
    ["idempotency_key_reused", "Idempotency-Key was already used for a different request"],
  ])("takes a new Idempotency-Key after a definitive %s, and says the admin can try again", async (code, message) => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code, message, field: null } }, code === "refund_failed" ? 502 : 422))
      .mockResolvedValueOnce(jsonResponse(refundBody(1000), 201));
    const onRefunded = vi.fn();
    renderWithQuery(<RefundDialog orderId={7} orderNumber="SF-10042" summary={summary} onRefunded={onRefunded} />);
    const dialog = await openDialog();
    const amount = within(dialog).getByLabelText("Amount (USD)");
    await userEvent.type(amount, "12.50");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $12.50" }));
    expect(await within(dialog).findByText(/Nothing was refunded/)).toBeInTheDocument();
    expect(amount).not.toHaveAttribute("readonly");

    // The admin may change the amount; the new attempt carries a new key.
    await userEvent.clear(amount);
    await userEvent.type(amount, "10");
    await userEvent.click(within(dialog).getByRole("button", { name: "Refund $10.00" }));
    await waitFor(() => expect(onRefunded).toHaveBeenCalledTimes(1));
    const [first, second] = fetchMock.mock.calls.map(([req]) => req as Request);
    expect(second.headers.get("Idempotency-Key")).toBeTruthy();
    expect(second.headers.get("Idempotency-Key")).not.toBe(first.headers.get("Idempotency-Key"));
    expect(await second.clone().json()).toEqual({
      amount_cents: 1000,
      reason: "",
    });
  });
});

describe("classifyRefundFailure", () => {
  it.each([
    [new ApiError({ code: "payment_provider_error", message: "x" }, 502), "ambiguous"],
    [new ApiError({ code: "request_in_progress", message: "x" }, 409), "ambiguous"],
    [new ApiError({ code: "network_error", message: "x" }, 0), "ambiguous"],
    [new ApiError({ code: "http_504", message: "x" }, 504), "ambiguous"],
    [new ApiError({ code: "refund_failed", message: "x" }, 502), "restart"],
    [new ApiError({ code: "idempotency_key_reused", message: "x" }, 422), "restart"],
    [
      new ApiError(
        {
          code: "refund_exceeds_remaining",
          message: "x",
          field: "amount_cents",
        },
        422,
      ),
      "fix",
    ],
  ] as const)("%o -> %s", (error, kind) => {
    expect(classifyRefundFailure(error)).toBe(kind);
  });
});
