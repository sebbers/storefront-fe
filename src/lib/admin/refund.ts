/**
 * Refund amount rules, shared by the refund dialog and its tests. The API is the authority
 * (it locks the payment and rejects refund_exceeds_remaining); this only stops obviously bad
 * input before the request.
 */

import { formatMoney } from "@/lib/money";
import { parseMoneyInput } from "@/lib/admin/money-input";

export interface RefundableSummary {
  currency: string;
  paid_cents: number;
  refunded_cents: number;
  pending_cents: number;
  remaining_cents: number;
}

export type RefundAmountCheck = { ok: true; cents: number; remainingAfter: number } | { ok: false; message: string };

export function checkRefundAmount(raw: string, summary: RefundableSummary): RefundAmountCheck {
  const parsed = parseMoneyInput(raw, summary.currency);
  if (!parsed.ok) return parsed;
  if (parsed.cents <= 0) return { ok: false, message: "The refund must be more than 0" };
  if (parsed.cents > summary.remaining_cents) {
    return {
      ok: false,
      message: `At most ${formatMoney(summary.remaining_cents, summary.currency)} can still be refunded`,
    };
  }
  return { ok: true, cents: parsed.cents, remainingAfter: summary.remaining_cents - parsed.cents };
}

/** Whether anything is left to refund (pending refunds count as used). */
export function isRefundable(summary: RefundableSummary | undefined, orderStatus: string): boolean {
  if (!summary) return false;
  return (orderStatus === "paid" || orderStatus === "partially_refunded") && summary.remaining_cents > 0;
}
