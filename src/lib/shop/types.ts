/** Contract types the storefront uses, named once. Never hand-write these: they come from the API. */

import type { Schema } from "@/lib/api";

export type Category = Schema<"CategoryOut">;
export type ProductSummary = Schema<"ProductSummary">;
export type ProductDetail = Schema<"ProductDetail">;
export type CatalogPrice = Schema<"PriceOut">;
export type CatalogImage = Schema<"ImageOut">;
export type CartOut = Schema<"CartOut">;
export type CartItem = Schema<"CartItemOut">;
export type Address = Schema<"Address">;
export type Quote = Schema<"QuoteOut">;
export type CheckoutOut = Schema<"CheckoutOut">;
export type OrderStatus = Schema<"OrderStatusOut">;
export type OrderDetail = Schema<"OrderDetailOut">;
export type OrderItem = Schema<"OrderItemOut">;
