import type { AccountSubscription } from "./pending-api";

export type SubscriptionStatus = AccountSubscription["status"];
export type StatusVariant = "success" | "warning" | "info" | "destructive" | "secondary" | "outline";

const STATUS: Record<SubscriptionStatus, { label: string; variant: StatusVariant }> = {
  trialing: { label: "Trial", variant: "info" },
  active: { label: "Active", variant: "success" },
  past_due: { label: "Past due", variant: "destructive" },
  incomplete: { label: "Incomplete", variant: "warning" },
  canceled: { label: "Canceled", variant: "secondary" },
};

export function subscriptionStatus(status: SubscriptionStatus): { label: string; variant: StatusVariant } {
  return STATUS[status] ?? { label: status, variant: "outline" };
}

/** Live subscriptions: still giving access (the API's partial unique index uses the same set). */
export function isLive(sub: Pick<AccountSubscription, "status">): boolean {
  return sub.status === "trialing" || sub.status === "active" || sub.status === "past_due";
}

/** The per-period amount before tax: unit price times quantity, in integer cents. */
export function periodAmountCents(sub: Pick<AccountSubscription, "unit_amount_cents" | "quantity">): number {
  return sub.unit_amount_cents * sub.quantity;
}

export interface SubscriptionView {
  status: { label: string; variant: StatusVariant };
  live: boolean;
  /** "Cancel at period end" is offered. */
  canCancel: boolean;
  /** "Resume" is offered (cancel_at_period_end is set and the period has not ended). */
  canResume: boolean;
  canChangeCard: boolean;
  /** Banner: the last renewal failed. */
  pastDue: boolean;
  /** Banner: a renewal charge needs 3-D Secure. */
  needsAuthentication: boolean;
  /** When access ends because it was canceled at period end. */
  endsAt: string | null;
  /** Next charge (date + amount before tax), or null when nothing is coming. */
  nextCharge: { at: string; amountCents: number; currency: string } | null;
  trialEndsAt: string | null;
}

/**
 * What the subscription card shows and which actions it offers. The API is the judge (it
 * answers 409 to an illegal transition); this only decides what to offer.
 */
export function describeSubscription(sub: AccountSubscription, now: Date = new Date()): SubscriptionView {
  const live = isLive(sub);
  const periodOver = new Date(sub.current_period_end).getTime() <= now.getTime();
  const canceling = live && sub.cancel_at_period_end;
  return {
    status: canceling ? { label: "Canceling", variant: "warning" } : subscriptionStatus(sub.status),
    live,
    canCancel: live && !sub.cancel_at_period_end,
    canResume: canceling && !periodOver,
    canChangeCard: live || sub.status === "incomplete",
    pastDue: sub.status === "past_due",
    needsAuthentication: !!sub.payment_action,
    endsAt: canceling ? sub.current_period_end : null,
    nextCharge:
      live && !sub.cancel_at_period_end && sub.next_charge_at
        ? {
            at: sub.next_charge_at,
            amountCents: sub.next_charge_amount_cents ?? periodAmountCents(sub),
            currency: sub.currency,
          }
        : null,
    trialEndsAt: sub.status === "trialing" ? sub.trial_ends_at : null,
  };
}

/** Live subscriptions first (past due on top, they need attention), then ended ones, newest first. */
export function sortSubscriptions<T extends AccountSubscription>(subs: readonly T[]): T[] {
  const rank = (s: T) => (s.status === "past_due" || s.payment_action ? 0 : isLive(s) ? 1 : s.status === "incomplete" ? 2 : 3);
  return [...subs].sort((a, b) => rank(a) - rank(b) || Date.parse(b.created_at) - Date.parse(a.created_at));
}
