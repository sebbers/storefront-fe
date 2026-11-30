import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AccountSubscription } from "@/lib/account/pending-api";
import { apiError, jsonResponse, stubFetch } from "@/lib/account/test-fetch";

import { renderWithQuery } from "../../../test/utils";

import { AddCardButton } from "./add-card-dialog";
import { RedeemPage } from "./redeem";
import { SubscriptionsPage } from "./subscriptions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const fakeConfig = jsonResponse({ payment_provider: "fake", stripe_publishable_key: null, app_name: "Tillset", github_oauth_enabled: false });

function sub(overrides: Partial<AccountSubscription> = {}): AccountSubscription {
  return {
    id: 7,
    product_id: 10,
    product_name: "Tillset Pro",
    price_id: 100,
    status: "active",
    quantity: 1,
    unit_amount_cents: 1250,
    currency: "USD",
    interval: "month",
    interval_count: 1,
    current_period_start: "2026-11-15T00:00:00Z",
    current_period_end: "2099-12-15T00:00:00Z",
    trial_ends_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    ended_at: null,
    payment_method_id: 5,
    payment_method: { brand: "visa", last4: "4242" },
    has_discount: false,
    discount_periods_remaining: null,
    next_charge_at: "2099-12-15T00:00:00Z",
    next_charge_amount_cents: 1250,
    created_at: "2026-11-15T00:00:00Z",
    ...overrides,
  };
}

const requests = (fetch: ReturnType<typeof stubFetch>) => fetch.mock.calls.map(([r]) => r as Request);

describe("SubscriptionsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the next charge and cancels at period end after confirming", async () => {
    let current = sub();
    const fetch = stubFetch({
      "GET /api/v1/account/subscriptions": () => jsonResponse([current]),
      "POST /api/v1/account/subscriptions/7/cancel": () => {
        current = sub({ cancel_at_period_end: true, next_charge_at: null });
        return jsonResponse(current);
      },
    });
    renderWithQuery(<SubscriptionsPage />);
    const card = await screen.findByRole("article", { name: "Tillset Pro" });
    expect(within(card).getAllByText("$12.50").length).toBeGreaterThan(0);
    expect(within(card).getByText("Next charge")).toBeInTheDocument();

    await userEvent.click(within(card).getByRole("button", { name: "Cancel subscription" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel at period end" }));
    expect(await screen.findByRole("button", { name: "Resume subscription" })).toBeInTheDocument();
    expect(screen.getByText("Canceling")).toBeInTheDocument();
    expect(screen.getByText("Access ends")).toBeInTheDocument();
    const cancel = requests(fetch).find((r) => r.method === "POST")!;
    expect(cancel.headers.get("X-Requested-With")).toBe("storefront");
  });

  it("keeps the confirm dialog open with the API's message when canceling fails", async () => {
    stubFetch({
      "GET /api/v1/account/subscriptions": jsonResponse([sub()]),
      "POST /api/v1/account/subscriptions/7/cancel": apiError(409, "subscription_not_active", "This subscription has already ended"),
    });
    renderWithQuery(<SubscriptionsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Cancel subscription" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel at period end" }));
    expect(await screen.findByText("This subscription has already ended")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("past due: banner with update card opens the card picker", async () => {
    stubFetch({
      "GET /api/v1/account/subscriptions": jsonResponse([sub({ status: "past_due" })]),
      "GET /api/v1/account/payment-methods": jsonResponse([
        { id: 5, brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030, is_default: true, created_at: "2026-01-01T00:00:00Z" },
        { id: 6, brand: "mastercard", last4: "4444", exp_month: 1, exp_year: 2031, is_default: false, created_at: "2026-01-01T00:00:00Z" },
      ]),
      "PUT /api/v1/account/subscriptions/7/payment-method": jsonResponse(sub({ status: "past_due", payment_method_id: 6 })),
    });
    renderWithQuery(<SubscriptionsPage />);
    expect(await screen.findByText("Your last payment failed")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Update card" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByLabelText(/Mastercard •••• 4444/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Use this card" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("requires_action in demo mode explains instead of offering Stripe authentication", async () => {
    stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "GET /api/v1/account/subscriptions": jsonResponse([
        sub({
          status: "past_due",
          payment_action: { type: "requires_action", client_secret: "pi_1_secret", order_number: "SF-10009", amount_cents: 1250, currency: "USD" },
        }),
      ]),
    });
    renderWithQuery(<SubscriptionsPage />);
    expect(await screen.findByText("Your bank needs you to confirm this payment")).toBeInTheDocument();
    expect(await screen.findByText(/isn't available in demo mode/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Authenticate payment" })).not.toBeInTheDocument();
  });

  it("empty and error states", async () => {
    stubFetch({ "GET /api/v1/account/subscriptions": jsonResponse([]) });
    const { unmount } = renderWithQuery(<SubscriptionsPage />);
    expect(await screen.findByText("No subscriptions yet")).toBeInTheDocument();
    unmount();
    stubFetch({ "GET /api/v1/account/subscriptions": apiError(500, "boom", "The service is unavailable") });
    renderWithQuery(<SubscriptionsPage />);
    expect(await screen.findByText("The service is unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("RedeemPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  const redeemed = {
    code: "ABCD-EFGH-JKMN-PQRS",
    order_number: "SF-10042",
    order_status: "paid",
    product_id: 1,
    product_name: "ClipStack",
    price_id: 3,
    price_kind: "recurring",
    redeemed_at: "2026-11-29T00:00:00Z",
  };

  it("puts code errors under the field and reuses the Idempotency-Key only for a retry of the same code", async () => {
    let calls = 0;
    const fetch = stubFetch({
      "POST /api/v1/account/redeem": () => {
        calls += 1;
        if (calls === 1) return apiError(502, "payment_provider_error", "Try again");
        if (calls === 2) return apiError(409, "code_already_redeemed", "That code has already been redeemed", "code");
        return jsonResponse(redeemed, 201);
      },
    });
    renderWithQuery(<RedeemPage />);
    const input = screen.getByRole("textbox", { name: "Code" });
    const submit = screen.getByRole("button", { name: "Redeem" });
    await userEvent.type(input, "abcd-efgh");
    await userEvent.click(submit);
    await screen.findByText("Try again");
    await userEvent.click(submit); // same code after a 5xx: same key
    const message = await screen.findByText("That code has already been redeemed");
    expect(input.getAttribute("aria-describedby")).toContain(message.id);
    await userEvent.clear(input);
    await userEvent.type(input, "ABCD-EFGH-JKMN-PQRS");
    await userEvent.click(submit); // a new code: a new key
    expect(await screen.findByText("ClipStack is now on your account")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View order" })).toHaveAttribute("href", "/account/orders/SF-10042");

    const keys = requests(fetch).map((r) => r.headers.get("Idempotency-Key"));
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });
});

describe("AddCardButton (demo mode)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates a SetupIntent, then saves the chosen test card", async () => {
    const fetch = stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": jsonResponse({ setup_intent_id: "seti_1", client_secret: "seti_1_secret" }, 201),
      "POST /api/v1/account/payment-methods": jsonResponse({ id: 1, brand: "visa", last4: "0002", exp_month: 12, exp_year: 2030, is_default: true, created_at: "2026-01-01T00:00:00Z" }, 201),
    });
    renderWithQuery(<AddCardButton userId={42} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add test card" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByLabelText(/Payments are declined/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add test card" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const posts = requests(fetch).filter((r) => r.method === "POST");
    expect(posts.map((r) => new URL(r.url).pathname)).toEqual(["/api/v1/account/payment-methods/setup-intent", "/api/v1/account/payment-methods"]);
    expect(posts[0]!.headers.get("idempotency-key")).toBeTruthy();
    expect(await posts[1]!.json()).toEqual({ provider_payment_method_id: "pm_card_declined" });
  });

  it("saves the working Visa under a per-account id", async () => {
    const fetch = stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": jsonResponse({ setup_intent_id: "seti_1", client_secret: "seti_1_secret" }, 201),
      "POST /api/v1/account/payment-methods": jsonResponse({ id: 1, brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030, is_default: true, created_at: "2026-01-01T00:00:00Z" }, 201),
    });
    renderWithQuery(<AddCardButton userId={42} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add test card" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add test card" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const save = requests(fetch).find((r) => r.method === "POST" && new URL(r.url).pathname === "/api/v1/account/payment-methods")!;
    expect(await save.json()).toEqual({ provider_payment_method_id: "pm_card_visa_u42" });
  });

  it("explains payment_method_taken on a shared demo card", async () => {
    stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": jsonResponse({ setup_intent_id: "seti_1", client_secret: "seti_1_secret" }, 201),
      "POST /api/v1/account/payment-methods": apiError(409, "payment_method_taken", "This payment method belongs to another account"),
    });
    renderWithQuery(<AddCardButton userId={42} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add test card" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByLabelText(/Payments are declined/));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add test card" }));
    expect(await within(dialog).findByText(/Another demo account already holds this test card/)).toBeInTheDocument();
  });

  it("shows why a card couldn't be saved", async () => {
    stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": jsonResponse({ setup_intent_id: "seti_1", client_secret: "seti_1_secret" }, 201),
      "POST /api/v1/account/payment-methods": apiError(409, "payment_method_taken", "This payment method belongs to another account"),
    });
    renderWithQuery(<AddCardButton userId={42} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add test card" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add test card" }));
    expect(await within(dialog).findByText("This payment method belongs to another account")).toBeInTheDocument();
  });
});
