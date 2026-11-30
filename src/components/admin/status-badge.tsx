import { Badge } from "@/components/ui/badge";

type Variant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info";

/** Every status the admin API returns, mapped to a badge color. Unknown values fall back to outline. */
const STATUS_VARIANTS: Record<string, Variant> = {
  // orders
  pending: "warning",
  paid: "success",
  failed: "destructive",
  canceled: "secondary",
  partially_refunded: "info",
  refunded: "secondary",
  // payments, refunds
  succeeded: "success",
  processing: "info",
  requires_action: "warning",
  // subscriptions
  incomplete: "warning",
  trialing: "info",
  active: "success",
  past_due: "destructive",
  // products
  draft: "outline",
  archived: "secondary",
  // experiments
  running: "success",
  stopped: "secondary",
  // jobs
  queued: "info",
  dead: "destructive",
  // webhooks
  processed: "success",
  // ledger
  balanced: "success",
  mismatched: "destructive",
  // invoices
  open: "info",
  void: "secondary",
  uncollectible: "destructive",
  // roles
  admin: "info",
  // generic
  inactive: "secondary",
  redeemed: "secondary",
  available: "success",
  expired: "secondary",
  revoked: "destructive",
};

export function statusLabel(status: string): string {
  const text = status.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A status pill. The text is always shown, so the color is never the only signal. */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <Badge variant={STATUS_VARIANTS[status] ?? "outline"} className={className}>
      {label ?? statusLabel(status)}
    </Badge>
  );
}
