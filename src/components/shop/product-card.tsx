import { KeyRoundIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { formatPrice, formatTrial } from "@/lib/money";
import { hasRecurringPrice, lowestPrice } from "@/lib/shop/pricing";
import { productPath } from "@/lib/shop/seo";
import type { ProductSummary } from "@/lib/shop/types";

import { ProductImage } from "./product-image";

/** "$29.00", or "From $3.00 / month" when the product has several prices. */
export function priceTeaser(product: Pick<ProductSummary, "prices">): string | null {
  const lowest = lowestPrice(product.prices);
  if (!lowest) return null;
  const label = formatPrice(lowest);
  return product.prices.length > 1 ? `From ${label}` : label;
}

/** The longest trial any of the product's prices offers, in days (0 for none). */
export function longestTrial(product: Pick<ProductSummary, "prices">): number {
  return product.prices.reduce((max, p) => Math.max(max, p.kind === "recurring" ? p.trial_days : 0), 0);
}

/** A product tile for listings: image, name, category, lowest price and badges. */
export function ProductCard({ product, priority = false }: { product: ProductSummary; priority?: boolean }) {
  const teaser = priceTeaser(product);
  const trial = formatTrial(longestTrial(product));
  const subscription = hasRecurringPrice(product.prices);
  return (
    <Link
      href={productPath(product.slug)}
      prefetch
      className="group flex w-full flex-col overflow-hidden rounded-xl border bg-card text-card-foreground transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <ProductImage
          image={product.image}
          fallbackAlt={product.name}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
          priority={priority}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {product.category ? <p className="text-xs font-medium text-muted-foreground">{product.category.name}</p> : null}
        <h3 className="font-heading leading-snug font-semibold group-hover:underline">{product.name}</h3>
        <div className="flex flex-wrap gap-1.5">
          {subscription ? <Badge variant="secondary">Subscription</Badge> : null}
          {trial ? <Badge variant="success">{trial}</Badge> : null}
          {product.delivers_license_key ? (
            <Badge variant="outline">
              <KeyRoundIcon aria-hidden /> License key
            </Badge>
          ) : null}
        </div>
        <p className="mt-auto pt-2 text-sm font-medium tabular-nums">{teaser ?? "Not for sale right now"}</p>
      </div>
    </Link>
  );
}
