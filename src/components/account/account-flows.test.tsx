import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountInvoice, AccountSubscription } from "@/lib/account/types";
import { apiError, jsonResponse, stubFetch } from "@/lib/account/test-fetch";
import type { User } from "@/lib/auth";

import { renderWithQuery } from "../../../test/utils";

import { AddCardButton } from "./add-card-dialog";
import { AccountOverview } from "./overview";
import { SettingsPage } from "./settings";
import { SubscriptionsPage } from "./subscriptions";
import { PayNowButton } from "./usage";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/account" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

/** A stand-in for Stripe.js: the Payment Element mounts and is ready at once. */
const stripe = {
  elements: vi.fn(),
  confirmSetup: vi.fn(),
  confirmCardPayment: vi.fn(),
};
const paymentElement = { on: vi.fn(), mount: vi.fn(), destroy: vi.fn(), update: vi.fn() };
const elements = { create: vi.fn(), submit: vi.fn() };
vi.mock("@stripe/stripe-js", () => ({ loadStripe: vi.fn(async () => stripe) }));

const stripeConfig = jsonResponse({ payment_provider: "stripe", stripe_publishable_key: "pk_test_123", app_name: "Tillset", github_oauth_enabled: false });
const fakeConfig = jsonResponse({ payment_provider: "fake", stripe_publishable_key: null, app_name: "Tillset", github_oauth_enabled: false });

const user: User = {
  id: 42,
  email: "ada@example.com",
  name: "Ada Lovelace",
  role: "customer",
  email_verified: true,
  has_password: true,
  created_at: "2026-01-01T00:00:00Z",
};

const card = (id: number, last4: string, isDefault: boolean) => ({
  id,
  brand: id === 6 ? "mastercard" : "visa",
  last4,
  exp_month: 12,
  exp_year: 2030,
  is_default: isDefault,
  created_at: "2026-01-01T00:00:00Z",
});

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

function invoice(overrides: Partial<AccountInvoice> = {}): AccountInvoice {
  return {
    id: 3,
    period: "2026-10",
    period_start: "2026-10-01T00:00:00Z",
    period_end: "2026-11-01T00:00:00Z",
    status: "open",
    subtotal_cents: 900,
    tax_cents: 0,
    total_cents: 900,
    currency: "USD",
    order_number: "SF-10050",
    finalized_at: "2026-11-01T00:00:00Z",
    next_retry_at: null,
    payable: true,
    payment_action: null,
    ...overrides,
  };
}

const requests = (fetch: ReturnType<typeof stubFetch>) => fetch.mock.calls.map(([r]) => r as Request);
const posts = (fetch: ReturnType<typeof stubFetch>, path: string) =>
  requests(fetch).filter((r) => r.method === "POST" && new URL(r.url).pathname === path);

beforeEach(() => {
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.info).mockClear();
  router.push.mockClear();
  stripe.elements.mockReset().mockReturnValue(elements);
  stripe.confirmSetup.mockReset();
  stripe.confirmCardPayment.mockReset();
  elements.create.mockReset().mockReturnValue(paymentElement);
  elements.submit.mockReset().mockResolvedValue({ selectedPaymentMethod: "card" });
  paymentElement.on.mockReset().mockImplementation((event: string, cb: () => void) => {
    if (event === "ready") queueMicrotask(cb);
  });
  paymentElement.mount.mockReset();
  paymentElement.destroy.mockReset();
  paymentElement.update.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("SettingsPage", () => {
  const sessions = [
    { id: 1, created_at: "2026-11-01T00:00:00Z", last_seen_at: "2026-11-29T00:00:00Z", expires_at: "2026-12-29T00:00:00Z", ip: "10.0.0.1", user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36", current: true },
    { id: 2, created_at: "2026-11-01T00:00:00Z", last_seen_at: "2026-11-20T00:00:00Z", expires_at: "2026-12-20T00:00:00Z", ip: "10.0.0.2", user_agent: "Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/131.0", current: false },
  ];

  function stubSettings(extra: Parameters<typeof stubFetch>[0] = {}) {
    let current = sessions;
    return stubFetch({
      "GET /api/v1/auth/me": jsonResponse(user),
      "GET /api/v1/account/sessions": () => jsonResponse(current),
      "DELETE /api/v1/account/sessions/2": () => {
        current = sessions.filter((s) => s.id !== 2);
        return jsonResponse(null, 204);
      },
      ...extra,
    });
  }

  it("maps invalid_password on a password change to the current password field", async () => {
    stubSettings({ "PATCH /api/v1/account/password": apiError(400, "invalid_password", "Password is incorrect", "current_password") });
    renderWithQuery(<SettingsPage initialUser={user} />);
    const form = screen.getByRole("form", { name: "Change password" });
    const u = userEvent.setup();
    await u.type(within(form).getByLabelText("Current password"), "wrong-password");
    await u.type(within(form).getByLabelText("New password"), "brand-new-password");
    await u.type(within(form).getByLabelText("Repeat new password"), "brand-new-password");
    await u.click(within(form).getByRole("button", { name: "Change password" }));
    const message = await within(form).findByText("Password is incorrect");
    const input = within(form).getByLabelText("Current password");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toContain(message.id);
  });

  it("checks the repeated password before calling the API", async () => {
    const fetch = stubSettings();
    renderWithQuery(<SettingsPage initialUser={user} />);
    const form = screen.getByRole("form", { name: "Change password" });
    const u = userEvent.setup();
    await u.type(within(form).getByLabelText("Current password"), "old-password-1");
    await u.type(within(form).getByLabelText("New password"), "brand-new-password");
    await u.type(within(form).getByLabelText("Repeat new password"), "brand-new-passwerd");
    await u.click(within(form).getByRole("button", { name: "Change password" }));
    expect(await within(form).findByText("The passwords don't match")).toBeInTheDocument();
    expect(requests(fetch).some((r) => r.method === "PATCH")).toBe(false);
  });

  it("refreshes the devices list after a password change signs the others out", async () => {
    let afterChange = false;
    const fetch = stubSettings({
      "GET /api/v1/account/sessions": () => jsonResponse(afterChange ? [sessions[0]] : sessions),
      "PATCH /api/v1/account/password": () => {
        afterChange = true;
        return jsonResponse({ status: "ok" });
      },
    });
    renderWithQuery(<SettingsPage initialUser={user} />);
    expect(await screen.findByRole("button", { name: "Sign out Firefox on Windows" })).toBeInTheDocument();
    const form = screen.getByRole("form", { name: "Change password" });
    const u = userEvent.setup();
    await u.type(within(form).getByLabelText("Current password"), "old-password-1");
    await u.type(within(form).getByLabelText("New password"), "brand-new-password");
    await u.type(within(form).getByLabelText("Repeat new password"), "brand-new-password");
    await u.click(within(form).getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Sign out Firefox on Windows" })).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Password changed. Other devices were signed out.");
    expect(requests(fetch).filter((r) => r.method === "GET" && r.url.endsWith("/account/sessions")).length).toBeGreaterThanOrEqual(2);
  });

  it("puts email_taken under the new email and invalid_password under the password", async () => {
    let calls = 0;
    stubSettings({
      "POST /api/v1/account/email": () => {
        calls += 1;
        return calls === 1
          ? apiError(409, "email_taken", "An account with this email already exists", "new_email")
          : apiError(400, "invalid_password", "Password is incorrect", "password");
      },
    });
    renderWithQuery(<SettingsPage initialUser={user} />);
    const form = screen.getByRole("form", { name: "Change email" });
    const u = userEvent.setup();
    await u.type(within(form).getByLabelText("New email"), "taken@example.com");
    await u.type(within(form).getByLabelText("Current password"), "my-password-1");
    await u.click(within(form).getByRole("button", { name: "Change email" }));
    const taken = await within(form).findByText("An account with this email already exists");
    expect(within(form).getByLabelText("New email").getAttribute("aria-describedby")).toContain(taken.id);

    await u.click(within(form).getByRole("button", { name: "Change email" }));
    const wrong = await within(form).findByText("Password is incorrect");
    expect(within(form).getByLabelText("Current password").getAttribute("aria-describedby")).toContain(wrong.id);
  });

  it("shows the verification notice after an email change, keeping the old email", async () => {
    stubSettings({ "POST /api/v1/account/email": jsonResponse({ status: "sent", new_email: "new@example.com" }, 202) });
    renderWithQuery(<SettingsPage initialUser={user} />);
    const form = screen.getByRole("form", { name: "Change email" });
    const u = userEvent.setup();
    await u.type(within(form).getByLabelText("New email"), "new@example.com");
    await u.type(within(form).getByLabelText("Current password"), "my-password-1");
    await u.click(within(form).getByRole("button", { name: "Change email" }));
    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("We sent a confirmation link to new@example.com");
    expect(notice).toHaveTextContent("keep using ada@example.com");
    expect(within(form).getByLabelText("New email")).toHaveValue("");
  });

  it("revokes another session and drops it from the list", async () => {
    const fetch = stubSettings();
    renderWithQuery(<SettingsPage initialUser={user} />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out Firefox on Windows" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Sign out Firefox on Windows" })).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Signed out Firefox on Windows.");
    const del = requests(fetch).find((r) => r.method === "DELETE")!;
    expect(del.headers.get("X-Requested-With")).toBe("storefront");
    expect(screen.getByText("This device")).toBeInTheDocument();
  });

  it("toasts when revoking fails", async () => {
    stubSettings({ "DELETE /api/v1/account/sessions/2": apiError(404, "not_found", "Session not found") });
    renderWithQuery(<SettingsPage initialUser={user} />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out Firefox on Windows" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Session not found"));
  });
});

describe("AccountOverview", () => {
  const unverified = { ...user, email_verified: false };
  const base = {
    "GET /api/v1/auth/me": jsonResponse(unverified),
    "GET /api/v1/account/subscriptions": jsonResponse([]),
    "GET /api/v1/account/orders": jsonResponse({ items: [], next_cursor: null }),
  };

  it("resends the verification link from the banner", async () => {
    const fetch = stubFetch({ ...base, "POST /api/v1/auth/resend-verification": jsonResponse({ status: "sent" }) });
    renderWithQuery(<AccountOverview initialUser={unverified} />);
    expect(screen.getByText("Verify your email")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Resend link" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("A new link is on its way to ada@example.com."));
    expect(posts(fetch, "/api/v1/auth/resend-verification")[0]!.headers.get("X-Requested-With")).toBe("storefront");
  });

  it("shows a rate limit on resend as an error", async () => {
    stubFetch({ ...base, "POST /api/v1/auth/resend-verification": apiError(429, "rate_limited", "Too many requests. Try again in a minute") });
    renderWithQuery(<AccountOverview initialUser={unverified} />);
    await userEvent.click(screen.getByRole("button", { name: "Resend link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many requests. Try again in a minute"));
  });

  it("hides the banner for a verified email", () => {
    stubFetch({ ...base, "GET /api/v1/auth/me": jsonResponse(user) });
    renderWithQuery(<AccountOverview initialUser={user} />);
    expect(screen.queryByText("Verify your email")).not.toBeInTheDocument();
  });
});

describe("PayNowButton", () => {
  function payRoute(responses: Response[]) {
    let i = 0;
    return () => responses[Math.min(i++, responses.length - 1)]!.clone();
  }
  const result = (outcome: string, extra: Record<string, unknown> = {}) =>
    jsonResponse({ outcome, failure_code: null, failure_message: null, invoice: invoice({ status: outcome === "charged" ? "paid" : "open" }), ...extra });

  it("reuses the Idempotency-Key after a 5xx and starts a new attempt after an outcome", async () => {
    const fetch = stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/invoices/3/pay": payRoute([
        apiError(502, "payment_provider_error", "The payment provider is unavailable"),
        result("payment_failed", { failure_code: "card_declined", failure_message: "Your card was declined" }),
        result("charged"),
      ]),
    });
    renderWithQuery(<PayNowButton invoice={invoice()} />);
    const button = screen.getByRole("button", { name: /Pay .* invoice/ });
    await userEvent.click(button);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The payment provider is unavailable"));
    await userEvent.click(button);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your card was declined"));
    await userEvent.click(button);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invoice paid. Thank you!"));

    const keys = posts(fetch, "/api/v1/account/invoices/3/pay").map((r) => r.headers.get("Idempotency-Key"));
    expect(keys).toHaveLength(3);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it("processing is reported as info", async () => {
    stubFetch({ "GET /api/v1/config/public": fakeConfig, "POST /api/v1/account/invoices/3/pay": result("processing") });
    renderWithQuery(<PayNowButton invoice={invoice()} />);
    await userEvent.click(screen.getByRole("button", { name: /Pay .* invoice/ }));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
  });

  it("no_payment_method offers to add a card, and the next click is a new attempt", async () => {
    const fetch = stubFetch({
      "GET /api/v1/config/public": fakeConfig,
      "POST /api/v1/account/invoices/3/pay": apiError(400, "no_payment_method", "Add a card to pay this invoice"),
    });
    renderWithQuery(<PayNowButton invoice={invoice()} />);
    const button = screen.getByRole("button", { name: /Pay .* invoice/ });
    await userEvent.click(button);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const [message, options] = vi.mocked(toast.error).mock.calls[0]!;
    expect(message).toBe("Add a card to pay this invoice");
    const action = (options as { action: { label: string; onClick: () => void } }).action;
    expect(action.label).toBe("Add card");
    action.onClick();
    expect(router.push).toHaveBeenCalledWith("/account/payment-methods");

    await userEvent.click(button);
    await waitFor(() => expect(posts(fetch, "/api/v1/account/invoices/3/pay")).toHaveLength(2));
    const keys = posts(fetch, "/api/v1/account/invoices/3/pay").map((r) => r.headers.get("Idempotency-Key"));
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("requires_action with Stripe runs confirmCardPayment with the client secret", async () => {
    stripe.confirmCardPayment.mockResolvedValue({ paymentIntent: { status: "succeeded" } });
    const action = { type: "requires_action", client_secret: "pi_9_secret_x", order_number: "SF-10050", amount_cents: 900, currency: "USD" } as const;
    stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "POST /api/v1/account/invoices/3/pay": jsonResponse({
        outcome: "requires_action",
        failure_code: "authentication_required",
        failure_message: null,
        invoice: invoice({ payment_action: action }),
      }),
    });
    renderWithQuery(<PayNowButton invoice={invoice()} />);
    await screen.findByRole("button", { name: /Pay .* invoice/ });
    await waitFor(() => expect(vi.mocked(toast.error)).not.toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: /Pay .* invoice/ }));
    await waitFor(() => expect(stripe.confirmCardPayment).toHaveBeenCalledWith("pi_9_secret_x"));
    expect(toast.success).toHaveBeenCalledWith("Payment confirmed. It can take a moment to show here.");
  });

  it("an invoice already waiting for 3-D Secure authenticates without charging again", async () => {
    stripe.confirmCardPayment.mockResolvedValue({ error: { code: "payment_intent_authentication_failure", message: "Authentication failed" } });
    const fetch = stubFetch({ "GET /api/v1/config/public": stripeConfig });
    const action = { type: "requires_action", client_secret: "pi_8_secret", order_number: "SF-10050", amount_cents: 900, currency: "USD" } as const;
    renderWithQuery(<PayNowButton invoice={invoice({ payment_action: action })} />);
    const button = screen.getByRole("button", { name: /Pay .* invoice/ });
    expect(button).toHaveTextContent("Authenticate");
    // Wait for the config so the click takes the Stripe path.
    await waitFor(() => expect(requests(fetch).some((r) => r.url.endsWith("/config/public"))).toBe(true));
    await new Promise((r) => setTimeout(r, 0));
    await userEvent.click(button);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Authentication failed"));
    expect(stripe.confirmCardPayment).toHaveBeenCalledWith("pi_8_secret");
    expect(posts(fetch, "/api/v1/account/invoices/3/pay")).toHaveLength(0);
  });
});

describe("SubscriptionsPage actions", () => {
  it("resumes a subscription that is canceling", async () => {
    let current = sub({ cancel_at_period_end: true, canceled_at: "2026-11-20T00:00:00Z", next_charge_at: null });
    const fetch = stubFetch({
      "GET /api/v1/account/subscriptions": () => jsonResponse([current]),
      "POST /api/v1/account/subscriptions/7/resume": () => {
        current = sub();
        return jsonResponse(current);
      },
    });
    renderWithQuery(<SubscriptionsPage />);
    const card = await screen.findByRole("article", { name: "Tillset Pro" });
    expect(within(card).getByText("Access ends")).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Resume subscription" }));
    expect(await within(card).findByRole("button", { name: "Cancel subscription" })).toBeInTheDocument();
    expect(within(card).getByText("Next charge")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Tillset Pro will renew as usual.");
    expect(posts(fetch, "/api/v1/account/subscriptions/7/resume")).toHaveLength(1);
  });

  it("toasts the API's message when resuming fails", async () => {
    stubFetch({
      "GET /api/v1/account/subscriptions": jsonResponse([sub({ cancel_at_period_end: true, next_charge_at: null })]),
      "POST /api/v1/account/subscriptions/7/resume": apiError(409, "subscription_not_active", "This subscription has already ended"),
    });
    renderWithQuery(<SubscriptionsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Resume subscription" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This subscription has already ended"));
  });

  it("changes the card of an active subscription", async () => {
    const fetch = stubFetch({
      "GET /api/v1/account/subscriptions": jsonResponse([sub()]),
      "GET /api/v1/account/payment-methods": jsonResponse([card(5, "4242", true), card(6, "4444", false)]),
      "PUT /api/v1/account/subscriptions/7/payment-method": jsonResponse(sub({ payment_method_id: 6, payment_method: { brand: "mastercard", last4: "4444" } })),
    });
    renderWithQuery(<SubscriptionsPage />);
    const article = await screen.findByRole("article", { name: "Tillset Pro" });
    await userEvent.click(within(article).getByRole("button", { name: "Change card" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Use this card" });
    await userEvent.click(await within(dialog).findByLabelText(/Mastercard •••• 4444/));
    await userEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Tillset Pro will be charged to the new card.");
    const put = requests(fetch).find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({ payment_method_id: 6 });
  });

  it("requires_action with Stripe: Authenticate payment calls confirmCardPayment", async () => {
    stripe.confirmCardPayment.mockResolvedValue({ paymentIntent: { status: "succeeded" } });
    stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "GET /api/v1/account/subscriptions": jsonResponse([
        sub({
          status: "past_due",
          payment_action: { type: "requires_action", client_secret: "pi_1_secret", order_number: "SF-10009", amount_cents: 1250, currency: "USD" },
        }),
      ]),
    });
    renderWithQuery(<SubscriptionsPage />);
    expect(await screen.findByText("Your bank needs you to confirm this payment")).toBeInTheDocument();
    expect(screen.queryByText("Your last payment failed")).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Authenticate payment" }));
    await waitFor(() => expect(stripe.confirmCardPayment).toHaveBeenCalledWith("pi_1_secret"));
    expect(toast.success).toHaveBeenCalledWith("Payment confirmed. It can take a moment to show here.");
  });

  it("requires_action with Stripe: a failed authentication is shown", async () => {
    stripe.confirmCardPayment.mockResolvedValue({ error: { code: "card_declined", message: "Your card was declined." } });
    stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "GET /api/v1/account/subscriptions": jsonResponse([
        sub({
          status: "past_due",
          payment_action: { type: "requires_action", client_secret: "pi_1_secret", order_number: "SF-10009", amount_cents: 1250, currency: "USD" },
        }),
      ]),
    });
    renderWithQuery(<SubscriptionsPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Authenticate payment" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your card was declined."));
  });
});

describe("AddCardButton (Stripe)", () => {
  const saved = jsonResponse(card(1, "4242", true), 201);
  const intent = jsonResponse({ setup_intent_id: "seti_1", client_secret: "seti_1_secret" }, 201);

  async function openAndSubmit() {
    renderWithQuery(<AddCardButton userId={42} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add card" }));
    const dialog = await screen.findByRole("dialog");
    const button = within(dialog).getByRole("button", { name: "Save card" });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    return dialog;
  }

  it("mounts a card-only Payment Element, confirms the SetupIntent and saves the card", async () => {
    stripe.confirmSetup.mockResolvedValue({ setupIntent: { status: "succeeded", payment_method: "pm_123" } });
    const fetch = stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": intent,
      "POST /api/v1/account/payment-methods": saved,
    });
    await openAndSubmit();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(stripe.elements).toHaveBeenCalledWith(expect.objectContaining({ mode: "setup", allowedPaymentMethodTypes: ["card"] }));
    expect(elements.submit).toHaveBeenCalled();
    expect(stripe.confirmSetup).toHaveBeenCalledWith(
      expect.objectContaining({
        elements,
        clientSecret: "seti_1_secret",
        redirect: "if_required",
        confirmParams: { return_url: `${window.location.origin}/account/payment-methods` },
      }),
    );
    expect(posts(fetch, "/api/v1/account/payment-methods/setup-intent")[0]!.headers.get("idempotency-key")).toBeTruthy();
    expect(await posts(fetch, "/api/v1/account/payment-methods")[0]!.json()).toEqual({ provider_payment_method_id: "pm_123" });
    expect(toast.success).toHaveBeenCalledWith("Card added.");
  });

  it("after Stripe confirmed the card, a failed save is retried without confirming again", async () => {
    stripe.confirmSetup.mockResolvedValue({ setupIntent: { status: "succeeded", payment_method: { id: "pm_456" } } });
    let saves = 0;
    const fetch = stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": intent,
      "POST /api/v1/account/payment-methods": () => (++saves === 1 ? apiError(503, "unavailable", "The service is unavailable. Try again shortly") : saved.clone()),
    });
    const dialog = await openAndSubmit();
    expect(await within(dialog).findByText("The service is unavailable. Try again shortly")).toBeInTheDocument();
    // The confirmed card can't be edited any more.
    expect(paymentElement.update).toHaveBeenCalledWith({ readOnly: true });
    await userEvent.click(within(dialog).getByRole("button", { name: "Try saving again" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(stripe.confirmSetup).toHaveBeenCalledTimes(1);
    const bodies = await Promise.all(posts(fetch, "/api/v1/account/payment-methods").map((r) => r.json()));
    expect(bodies).toEqual([{ provider_payment_method_id: "pm_456" }, { provider_payment_method_id: "pm_456" }]);
  });

  it("shows Stripe's error and lets the customer fix the card", async () => {
    stripe.confirmSetup
      .mockResolvedValueOnce({ error: { code: "card_declined", message: "Your card was declined." } })
      .mockResolvedValueOnce({ setupIntent: { status: "succeeded", payment_method: "pm_789" } });
    const fetch = stubFetch({
      "GET /api/v1/config/public": stripeConfig,
      "POST /api/v1/account/payment-methods/setup-intent": intent,
      "POST /api/v1/account/payment-methods": saved,
    });
    const dialog = await openAndSubmit();
    expect(await within(dialog).findByText("Your card was declined.")).toBeInTheDocument();
    expect(posts(fetch, "/api/v1/account/payment-methods")).toHaveLength(0);
    // Not confirmed: the customer can still fix the card.
    expect(paymentElement.update).not.toHaveBeenCalledWith({ readOnly: true });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save card" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(stripe.confirmSetup).toHaveBeenCalledTimes(2);
    // Same dialog, same key: the API hands back the same SetupIntent.
    const keys = posts(fetch, "/api/v1/account/payment-methods/setup-intent").map((r) => r.headers.get("idempotency-key"));
    expect(new Set(keys).size).toBe(1);
  });

  it("an invalid card in the element stops before creating a SetupIntent", async () => {
    elements.submit.mockResolvedValue({ error: { code: "incomplete_number", message: "Your card number is incomplete." } });
    const fetch = stubFetch({ "GET /api/v1/config/public": stripeConfig });
    const dialog = await openAndSubmit();
    expect(await within(dialog).findByText("Your card number is incomplete.")).toBeInTheDocument();
    expect(posts(fetch, "/api/v1/account/payment-methods/setup-intent")).toHaveLength(0);
    expect(stripe.confirmSetup).not.toHaveBeenCalled();
  });
});
