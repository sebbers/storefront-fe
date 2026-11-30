import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CheckoutOut } from "@/lib/shop/types";

import { jsonResponse, renderWithQuery } from "../../../test/utils";

import { FakePaymentPanel } from "./fake-payment-panel";

/** The API client passes a Request; plain fetch calls pass a string. */
const requestUrl = (input: unknown) => (input instanceof Request ? input.url : String(input));

function checkout(overrides: Partial<CheckoutOut> = {}): CheckoutOut {
  return {
    order_number: "SF-10042",
    status: "pending",
    mode: "payment",
    client_secret: "fake_secret",
    total_cents: 1900,
    currency: "USD",
    ...overrides,
  };
}

function stubFetch() {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    jsonResponse({ order_number: "SF-10042", order_status: "paid" }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("<FakePaymentPanel /> (demo mode)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("offers Pay successfully and Decline for a payment", async () => {
    const fetchMock = stubFetch();
    const onDone = vi.fn();
    renderWithQuery(<FakePaymentPanel checkout={checkout()} onDone={onDone} />);
    expect(screen.getByRole("heading", { name: "Test payment (demo mode)" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(requestUrl(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/dev\/fake-payments\/SF-10042\/fail$/);
  });

  it("has no Decline for a free trial (setup mode) and confirms with setup-succeed", async () => {
    const fetchMock = stubFetch();
    const onDone = vi.fn();
    renderWithQuery(<FakePaymentPanel checkout={checkout({ mode: "setup", total_cents: 0 })} onDone={onDone} />);
    expect(screen.queryByRole("button", { name: "Decline" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pay successfully" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(requestUrl(fetchMock.mock.calls[0][0])).toMatch(/\/setup-succeed$/);
  });
});
