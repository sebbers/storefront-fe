import { hasRecurringPrice } from "@/lib/shop/pricing";
import type { ProductSummary } from "@/lib/shop/types";

/**
 * The home page's featured products. The API has no "featured" flag, so pick a varied set: take
 * products round-robin across categories (in the order categories first appear), preferring ones
 * with an image and a price, until `count` are chosen.
 */
export function featuredProducts(products: readonly ProductSummary[], count = 8): ProductSummary[] {
  const buyable = products.filter((p) => p.prices.length > 0);
  const ranked = [...buyable].sort((a, b) => Number(!!b.image) - Number(!!a.image));
  const buckets = new Map<string, ProductSummary[]>();
  for (const product of ranked) {
    const key = product.category?.slug ?? "";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(product);
    else buckets.set(key, [product]);
  }
  const picked: ProductSummary[] = [];
  const queues = [...buckets.values()];
  while (picked.length < count && queues.some((q) => q.length)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) picked.push(next);
      if (picked.length >= count) break;
    }
  }
  return picked;
}

/** Products with at least one subscription price (the pricing page's plans). */
export function subscriptionProducts(products: readonly ProductSummary[]): ProductSummary[] {
  return products.filter((p) => hasRecurringPrice(p.prices));
}
