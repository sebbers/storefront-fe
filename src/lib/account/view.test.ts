import { describe, expect, it } from "vitest";

import { authErrorHint, githubStartHref, oauthErrorMessage } from "./auth-errors";
import type { AccountSubscription } from "./pending-api";
import { changePasswordSchema, loginSchema, redeemSchema, registerSchema } from "./schemas";
import { describeSubscription, isLive, periodAmountCents, sortSubscriptions } from "./subscription-view";
import { isSharedTestCard, testCardProviderId } from "./test-cards";
import { postAuthDestination } from "./use-auth-redirect";
import { mergeTierCharges, tierRangeLabel, tierRanges } from "./usage-view";

const NOW = new Date("2026-11-29T12:00:00Z");

function sub(overrides: Partial<AccountSubscription> = {}): AccountSubscription {
  return {
    id: 1,
    product_id: 10,
    product_name: "Tillset Pro",
    price_id: 100,
    status: "active",
    quantity: 1,
    unit_amount_cents: 900,
    currency: "USD",
    interval: "month",
    interval_count: 1,
    current_period_start: "2026-11-15T00:00:00Z",
    current_period_end: "2026-12-15T00:00:00Z",
    trial_ends_at: null,
    cancel_at_period_end: false,
    canceled_at: null,
    ended_at: null,
    payment_method_id: 5,
    payment_method: { brand: "visa", last4: "4242" },
    has_discount: false,
    discount_periods_remaining: null,
    next_charge_at: "2026-12-15T00:00:00Z",
    next_charge_amount_cents: 900,
    created_at: "2026-11-15T00:00:00Z",
    ...overrides,
  };
}

describe("describeSubscription", () => {
  it("active: next charge, cancel offered", () => {
    const v = describeSubscription(sub(), NOW);
    expect(v.status).toEqual({ label: "Active", variant: "success" });
    expect(v.nextCharge).toEqual({ at: "2026-12-15T00:00:00Z", amountCents: 900, currency: "USD" });
    expect(v.canCancel).toBe(true);
    expect(v.canResume).toBe(false);
    expect(v.pastDue).toBe(false);
  });

  it("canceling at period end: resume offered, no next charge, ends at period end", () => {
    const v = describeSubscription(sub({ cancel_at_period_end: true, next_charge_at: null }), NOW);
    expect(v.status.label).toBe("Canceling");
    expect(v.canCancel).toBe(false);
    expect(v.canResume).toBe(true);
    expect(v.nextCharge).toBeNull();
    expect(v.endsAt).toBe("2026-12-15T00:00:00Z");
  });

  it("no resume once the period is over", () => {
    const v = describeSubscription(sub({ cancel_at_period_end: true, current_period_end: "2026-11-28T00:00:00Z" }), NOW);
    expect(v.canResume).toBe(false);
  });

  it("trialing shows the trial end and the first charge", () => {
    const v = describeSubscription(
      sub({ status: "trialing", trial_ends_at: "2026-12-01T00:00:00Z", next_charge_at: "2026-12-01T00:00:00Z", next_charge_amount_cents: 1800, quantity: 2 }),
      NOW,
    );
    expect(v.status.label).toBe("Trial");
    expect(v.trialEndsAt).toBe("2026-12-01T00:00:00Z");
    expect(v.nextCharge?.amountCents).toBe(1800);
  });

  it("falls back to unit price times quantity when the API sends no amount", () => {
    const v = describeSubscription(sub({ quantity: 3, next_charge_amount_cents: null }), NOW);
    expect(v.nextCharge?.amountCents).toBe(2700);
  });

  it("past_due and requires_action raise banners", () => {
    const v = describeSubscription(
      sub({
        status: "past_due",
        payment_action: { type: "requires_action", client_secret: "pi_1_secret", order_number: "SF-1", amount_cents: 900, currency: "USD" },
      }),
      NOW,
    );
    expect(v.pastDue).toBe(true);
    expect(v.needsAuthentication).toBe(true);
    expect(v.status.variant).toBe("destructive");
  });

  it("canceled: nothing to do", () => {
    const v = describeSubscription(sub({ status: "canceled", ended_at: "2026-11-01T00:00:00Z", next_charge_at: null }), NOW);
    expect(v.live).toBe(false);
    expect(v.canCancel || v.canResume || v.canChangeCard).toBe(false);
    expect(v.nextCharge).toBeNull();
  });

  it("isLive / periodAmountCents", () => {
    expect(["trialing", "active", "past_due", "canceled", "incomplete"].map((s) => isLive({ status: s as AccountSubscription["status"] }))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(periodAmountCents({ unit_amount_cents: 1999, quantity: 3 })).toBe(5997);
  });

  it("sorts attention first, then live, then ended, newest first", () => {
    const list = [
      sub({ id: 1, status: "canceled", created_at: "2026-10-01T00:00:00Z" }),
      sub({ id: 2, status: "active", created_at: "2026-09-01T00:00:00Z" }),
      sub({ id: 3, status: "active", created_at: "2026-11-01T00:00:00Z" }),
      sub({ id: 4, status: "past_due", created_at: "2026-08-01T00:00:00Z" }),
    ];
    expect(sortSubscriptions(list).map((s) => s.id)).toEqual([4, 3, 2, 1]);
  });
});

describe("auth errors", () => {
  it("maps OAuth callback codes", () => {
    expect(oauthErrorMessage(null)).toBeNull();
    expect(oauthErrorMessage("oauth_denied")).toMatch(/canceled/);
    expect(oauthErrorMessage("something_new")).toMatch(/didn't work/);
  });

  it("hints by code", () => {
    expect(authErrorHint("account_locked")).toBe("reset_password");
    expect(authErrorHint("email_taken")).toBe("log_in");
    expect(authErrorHint("rate_limited")).toBe("wait");
    expect(authErrorHint("invalid_credentials")).toBeNull();
  });

  it("builds the GitHub start URL", () => {
    expect(githubStartHref("/account?tab=1")).toBe("/api/v1/auth/oauth/github/start?redirect_to=%2Faccount%3Ftab%3D1");
  });

  it("post-auth destination only allows relative paths", () => {
    expect(postAuthDestination(null)).toBe("/account");
    expect(postAuthDestination("/account/orders/SF-1")).toBe("/account/orders/SF-1");
    expect(postAuthDestination("//evil.com")).toBe("/");
    expect(postAuthDestination("https://evil.com")).toBe("/");
  });
});

describe("schemas", () => {
  it("login trims email and needs a password", () => {
    expect(loginSchema.safeParse({ email: " a@b.co ", password: "x" })).toMatchObject({ success: true, data: { email: "a@b.co" } });
    expect(loginSchema.safeParse({ email: "nope", password: "" }).success).toBe(false);
  });

  it("register needs a 10+ character password, name optional", () => {
    expect(registerSchema.safeParse({ name: "", email: "a@b.co", password: "123456789" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "", email: "a@b.co", password: "1234567890" }).success).toBe(true);
  });

  it("change password requires a match", () => {
    const r = changePasswordSchema.safeParse({ current_password: "x", new_password: "1234567890", confirm: "123456789x" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["confirm"]);
  });

  it("redeem trims the code", () => {
    expect(redeemSchema.parse({ code: "  ABCD-EFGH " }).code).toBe("ABCD-EFGH");
    expect(redeemSchema.safeParse({ code: "   " }).success).toBe(false);
  });
});

describe("usage tiers", () => {
  it("labels ranges", () => {
    expect(tierRangeLabel(1, 1000)).toBe("1–1,000");
    expect(tierRangeLabel(1001, null)).toBe("1,001+");
    expect(tierRangeLabel(5, 5)).toBe("5");
  });

  it("turns up_to boundaries into ranges", () => {
    expect(tierRanges([{ up_to: 1000, unit_cents: 0 }, { up_to: 10000, unit_cents: 2 }, { up_to: null, unit_cents: 1 }])).toEqual([
      { fromUnit: 1, upTo: 1000, unitCents: 0 },
      { fromUnit: 1001, upTo: 10000, unitCents: 2 },
      { fromUnit: 10001, upTo: null, unitCents: 1 },
    ]);
  });

  it("merges per-month tier charges with integer sums", () => {
    const merged = mergeTierCharges([
      { tiers: [{ from_unit: 1, up_to: 1000, unit_cents: 0, units: 1000, amount_cents: 0 }, { from_unit: 1001, up_to: null, unit_cents: 2, units: 50, amount_cents: 100 }] },
      { tiers: [{ from_unit: 1001, up_to: null, unit_cents: 2, units: 5, amount_cents: 10 }] },
    ]);
    expect(merged).toEqual([
      { from_unit: 1, up_to: 1000, unit_cents: 0, units: 1000, amount_cents: 0 },
      { from_unit: 1001, up_to: null, unit_cents: 2, units: 55, amount_cents: 110 },
    ]);
  });
});

describe("test cards", () => {
  it("gives each account its own working Visa id and keeps outcome cards exact", () => {
    expect(testCardProviderId("pm_card_visa", 7)).toBe("pm_card_visa_u7");
    expect(testCardProviderId("pm_card_declined", 7)).toBe("pm_card_declined");
    expect(testCardProviderId("pm_card_authentication_required", 7)).toBe("pm_card_authentication_required");
    expect(isSharedTestCard("pm_card_visa")).toBe(false);
    expect(isSharedTestCard("pm_card_declined")).toBe(true);
  });
});
