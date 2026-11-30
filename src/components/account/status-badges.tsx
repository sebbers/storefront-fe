import { Badge } from "@/components/ui/badge";
import type { Schema } from "@/lib/api";
import { subscriptionStatus, type StatusVariant } from "@/lib/account/subscription-view";
import type { AccountInvoice, AccountSubscription } from "@/lib/account/pending-api";

type OrderStatus = Schema<"OrderSummaryOut">["status"];

const ORDER: Record<OrderStatus, { label: string; variant: StatusVariant }> = {
  pending: { label: "Pending", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  canceled: { label: "Canceled", variant: "secondary" },
  partially_refunded: { label: "Partially refunded", variant: "info" },
  refunded: { label: "Refunded", variant: "info" },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const s = ORDER[status] ?? { label: status, variant: "outline" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export function SubscriptionStatusBadge({ subscription }: { subscription: Pick<AccountSubscription, "status" | "cancel_at_period_end"> }) {
  const live = subscription.status === "active" || subscription.status === "trialing" || subscription.status === "past_due";
  const s = live && subscription.cancel_at_period_end ? { label: "Canceling", variant: "warning" as const } : subscriptionStatus(subscription.status);
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

const INVOICE: Record<AccountInvoice["status"], { label: string; variant: StatusVariant }> = {
  open: { label: "Open", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  void: { label: "Void", variant: "secondary" },
  uncollectible: { label: "Unpaid", variant: "destructive" },
};

export function InvoiceStatusBadge({ status }: { status: AccountInvoice["status"] }) {
  const s = INVOICE[status] ?? { label: status, variant: "outline" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

/** "Visa •••• 4242". */
export function cardLabel(card: { brand: string; last4: string | null }): string {
  const brand = card.brand ? card.brand.charAt(0).toUpperCase() + card.brand.slice(1) : "Card";
  return card.last4 ? `${brand} •••• ${card.last4}` : brand;
}
