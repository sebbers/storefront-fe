/** Storefront query keys. All start with "shop" (see src/lib/query-keys.ts). The cart is shared: queryKeys.cart. */
export const shopKeys = {
  all: ["shop"] as const,
  publicConfig: ["shop", "public-config"] as const,
  quote: (fingerprint: string) => ["shop", "quote", fingerprint] as const,
  orderStatus: (number: string) => ["shop", "order-status", number] as const,
  /** Keyed by the order status too: the receipt seen while failed must not be reused once paid. */
  orderDetail: (number: string, status: string) => ["shop", "order-detail", number, status] as const,
};
