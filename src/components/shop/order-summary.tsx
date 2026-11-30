import { Money } from "@/components/ui/money";
import { summaryRows, type SummaryTotals } from "@/lib/shop/cart-display";
import { cn } from "@/lib/utils";

/** Subtotal / discount / tax / total as a definition list. All amounts come from the API. */
export function OrderSummaryRows({
  totals,
  currency,
  hasTrial = false,
  taxLabel,
  className,
}: {
  totals: SummaryTotals;
  currency: string;
  hasTrial?: boolean;
  taxLabel?: string;
  className?: string;
}) {
  const rows = summaryRows(totals, { hasTrial, taxLabel });
  return (
    <dl className={cn("flex flex-col gap-2 text-sm", className)}>
      {rows.map((row) => (
        <div
          key={row.kind}
          data-row={row.kind}
          className={cn(
            "flex items-baseline justify-between gap-4",
            row.kind === "total" && "mt-1 border-t pt-3 text-base font-semibold",
            row.kind === "discount" && "text-success",
          )}
        >
          <dt className={cn(row.kind !== "total" && "text-muted-foreground", row.kind === "discount" && "text-success")}>{row.label}</dt>
          <dd>
            {row.kind === "discount" ? (
              <span className="tabular-nums">
                −<Money cents={-row.cents} currency={currency} className="text-success" />
              </span>
            ) : (
              <Money cents={row.cents} currency={currency} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
