/** Contract-shaped fixtures for the storefront's tests. Not imported by app code. */

import type { CartItem, CartOut, CatalogPrice, ProductSummary } from "@/lib/shop/types";

export function price(overrides: Partial<CatalogPrice> = {}): CatalogPrice {
  return {
    id: 1,
    amount_cents: 2900,
    currency: "USD",
    kind: "one_time",
    interval: null,
    interval_count: 1,
    trial_days: 0,
    ...overrides,
  };
}

export const monthly = (amount_cents: number, overrides: Partial<CatalogPrice> = {}) =>
  price({ id: 10, amount_cents, kind: "recurring", interval: "month", ...overrides });
export const yearly = (amount_cents: number, overrides: Partial<CatalogPrice> = {}) =>
  price({ id: 11, amount_cents, kind: "recurring", interval: "year", ...overrides });

export function product(overrides: Partial<ProductSummary> = {}): ProductSummary {
  return {
    id: 1,
    slug: "clipstack",
    name: "ClipStack",
    category: { id: 1, slug: "desktop-apps", name: "Desktop Apps" },
    delivers_license_key: true,
    image: null,
    prices: [price()],
    ...overrides,
  };
}

export function cartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    id: 1,
    price_id: 1,
    product_id: 1,
    product_name: "TidyDesk",
    product_slug: "tidy-desk",
    price_kind: "one_time",
    interval: null,
    interval_count: 1,
    trial_days: 0,
    quantity: 1,
    unit_amount_cents: 2900,
    subtotal_cents: 2900,
    discount_cents: 0,
    line_total_cents: 2900,
    available: true,
    ...overrides,
  };
}

export function cart(overrides: Partial<CartOut> = {}): CartOut {
  const items = overrides.items ?? [cartItem()];
  return {
    items,
    item_count: items.reduce((n, i) => n + i.quantity, 0),
    subtotal_cents: 2900,
    discount_cents: 0,
    total_cents: 2900,
    currency: "USD",
    discount_code: null,
    discount_error: null,
    ...overrides,
  };
}
