"use client";

import { CheckIcon, Loader2Icon, RepeatIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { track, useExperiment } from "@/lib/analytics";
import { errorMessage } from "@/lib/errors";
import { formatIntervalShort, formatMoney, formatTrial } from "@/lib/money";
import { useAddToCart } from "@/lib/shop/cart";
import {
  findIntervalPrice,
  intervalOrder,
  PRICING_EXPERIMENT,
  pricingExperimentProps,
  yearlySavings,
  type BillingInterval,
} from "@/lib/shop/pricing";
import { productPath } from "@/lib/shop/seo";
import type { CatalogPrice, ProductSummary } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

const INTERVAL_LABEL: Record<BillingInterval, string> = { month: "Monthly", year: "Yearly" };

/** The best yearly saving across plans, for the toggle's "save up to N%". */
function bestSavingsPercent(products: ProductSummary[]): number {
  return products.reduce((best, p) => {
    const s = yearlySavings(findIntervalPrice(p.prices, "month"), findIntervalPrice(p.prices, "year"));
    return s ? Math.max(best, s.percent) : best;
  }, 0);
}

/**
 * /pricing: the subscription plans, running the "pricing_page" experiment. "control" leads with
 * monthly prices; "annual_first" leads with yearly prices and their savings. While the
 * assignment loads, a skeleton (never the wrong variant); if it fails, the control.
 */
export function PricingView({ products }: { products: ProductSummary[] }) {
  const { variant } = useExperiment(PRICING_EXPERIMENT);
  if (!products.length) {
    return (
      <EmptyState
        icon={<RepeatIcon aria-hidden />}
        title="No subscription plans right now"
        description="Every product in the store can still be bought outright."
        action={
          <Link href="/" className={buttonVariants()}>
            Browse products
          </Link>
        }
      />
    );
  }
  if (variant === undefined) return <PricingSkeleton count={products.length} />;
  return <PricingPlans products={products} variant={variant} />;
}

function PricingPlans({ products, variant }: { products: ProductSummary[]; variant: string | null }) {
  const order = intervalOrder(variant);
  const [interval, setSelectedInterval] = useState<BillingInterval>(order[0]);
  const experiment = pricingExperimentProps(variant);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track("pricing_view", { ...pricingExperimentProps(variant), plan_count: products.length, first_interval: order[0] });
  }, [variant, products.length, order]);

  const best = bestSavingsPercent(products);
  const name = useId();
  return (
    <div className="flex flex-col gap-8" data-variant={experiment.variant ?? "unassigned"}>
      <fieldset className="flex flex-col items-center gap-2">
        <legend className="sr-only">Billing period</legend>
        <div className="inline-flex rounded-full border bg-muted p-1" data-testid="interval-toggle">
          {order.map((option) => (
            <label
              key={option}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                interval === option ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={interval === option}
                onChange={() => setSelectedInterval(option)}
                className="sr-only"
              />
              {INTERVAL_LABEL[option]}
              {option === "year" && best > 0 ? <Badge variant="highlight">Save up to {best}%</Badge> : null}
            </label>
          ))}
        </div>
      </fieldset>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <li key={product.id} className="flex">
            <PlanCard product={product} interval={interval} experiment={experiment} order={order} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanCard({
  product,
  interval,
  experiment,
  order,
}: {
  product: ProductSummary;
  interval: BillingInterval;
  experiment: ReturnType<typeof pricingExperimentProps>;
  order: [BillingInterval, BillingInterval];
}) {
  const monthly = findIntervalPrice(product.prices, "month");
  const yearly = findIntervalPrice(product.prices, "year");
  const byInterval: Record<BillingInterval, CatalogPrice | undefined> = { month: monthly, year: yearly };
  // The selected interval if the plan has it, else whichever it does have (in the variant's order).
  const shown = byInterval[interval] ?? byInterval[order[0]] ?? byInterval[order[1]] ?? product.prices.find((p) => p.kind === "recurring");
  const other = shown === monthly ? yearly : shown === yearly ? monthly : undefined;
  const savings = yearlySavings(monthly, yearly);
  const add = useAddToCart();

  if (!shown) return null;
  const trial = formatTrial(shown.trial_days);
  const showSavings = savings && shown === yearly;

  async function onAdd() {
    if (!shown) return;
    try {
      await add.mutateAsync({
        priceId: shown.id,
        analytics: { source: "pricing_page", ...experiment, interval: shown.interval },
      });
      toast.success(`${product.name} is in your cart`);
    } catch {
      // shown under the button
    }
  }

  return (
    <article className="flex w-full flex-col gap-5 rounded-xl border bg-card p-6" aria-labelledby={`plan-${product.id}`}>
      <div className="flex flex-col gap-1">
        {product.category ? <p className="text-xs font-medium text-muted-foreground">{product.category.name}</p> : null}
        <h2 id={`plan-${product.id}`} className="text-lg font-semibold">
          <Link href={productPath(product.slug)} className="hover:underline">
            {product.name}
          </Link>
        </h2>
      </div>
      <div className="flex flex-col gap-1" data-testid="plan-price">
        <p className="flex items-baseline gap-1">
          <span className="text-3xl font-semibold tabular-nums">{formatMoney(shown.amount_cents, shown.currency)}</span>
          <span className="text-sm text-muted-foreground">
            {shown.interval ? formatIntervalShort(shown.interval, shown.interval_count) : ""}
          </span>
        </p>
        {showSavings ? (
          <p className="text-sm font-medium text-success" data-testid="plan-savings">
            Save {formatMoney(savings.cents, savings.currency)} a year ({savings.percent}%) vs monthly
          </p>
        ) : null}
        {other ? (
          <p className="text-xs text-muted-foreground">
            or {formatMoney(other.amount_cents, other.currency)}
            {other.interval ? formatIntervalShort(other.interval, other.interval_count) : ""}{" "}
            {other === yearly ? "billed yearly" : "billed monthly"}
          </p>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {trial ? (
          <li className="flex items-center gap-2">
            <CheckIcon className="size-4 text-success" aria-hidden /> {trial}, cancel any time
          </li>
        ) : null}
        <li className="flex items-center gap-2">
          <CheckIcon className="size-4 text-success" aria-hidden /> Manage or cancel from your account
        </li>
        {product.delivers_license_key ? (
          <li className="flex items-center gap-2">
            <CheckIcon className="size-4 text-success" aria-hidden /> License key delivered instantly
          </li>
        ) : null}
      </ul>
      <div className="mt-auto flex flex-col gap-2">
        <Button size="lg" className="h-10" onClick={onAdd} disabled={add.isPending}>
          {add.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {trial ? "Start free trial" : "Add to cart"}
        </Button>
        {add.isSuccess ? (
          <Link href="/cart" className={buttonVariants({ variant: "outline" })}>
            Go to cart
          </Link>
        ) : null}
        {add.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(add.error)}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function PricingSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading plans">
      <Skeleton className="mx-auto h-10 w-56 rounded-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: Math.min(count, 6) }, (_, i) => (
          <Skeleton key={i} className="h-80 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
