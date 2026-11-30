import {
  formatBillingCadence,
  formatMoney,
  formatPrice,
  formatTrial,
  type FormatMoneyOptions,
  type Price as PriceData,
} from "@/lib/money";
import { cn } from "@/lib/utils";

type MoneyProps = {
  /** Integer minor units, as the API sends them. */
  cents: number;
  currency: string;
  className?: string;
} & FormatMoneyOptions;

/** An amount: <Money cents={4900} currency="USD" /> -> "$49.00". Tabular digits so columns align. */
export function Money({ cents, currency, className, ...options }: MoneyProps) {
  return (
    <span data-slot="money" className={cn("tabular-nums", cents < 0 && "text-destructive", className)}>
      {formatMoney(cents, currency, options)}
    </span>
  );
}

type PriceProps = {
  price: Pick<PriceData, "amount_cents" | "currency" | "kind" | "interval" | "interval_count"> &
    Partial<Pick<PriceData, "trial_days">>;
  /** Also show "Billed yearly" and the trial under the amount. */
  showDetails?: boolean;
  className?: string;
};

/**
 * A catalog price: "$49.00" for one-time, "$9.00 / month" for recurring, optionally with the
 * cadence and trial ("Billed yearly · 14-day free trial").
 */
export function Price({ price, showDetails = false, className }: PriceProps) {
  const trial = formatTrial(price.trial_days);
  const recurring = price.kind === "recurring" && price.interval;
  return (
    <span data-slot="price" className={cn("inline-flex flex-col", className)}>
      <span className="font-medium tabular-nums">{formatPrice(price)}</span>
      {showDetails && (recurring || trial) ? (
        <span className="text-xs text-muted-foreground">
          {[recurring ? formatBillingCadence(price.interval!, price.interval_count) : null, trial]
            .filter(Boolean)
            .join(" · ")}
        </span>
      ) : null}
    </span>
  );
}
