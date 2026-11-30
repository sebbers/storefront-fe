"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { track } from "@/lib/analytics";
import { unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import type { CartOut } from "@/lib/shop/types";

/**
 * Cart mutations. Every cart endpoint answers with the recalculated cart, which is written
 * straight into the shared ["cart"] query (header badge + cart page). They all run in the
 * browser through `api`: the first add creates the guest cart and its sf_cart cookie, which only
 * reaches the browser through /api/*.
 */

function useWriteCart() {
  const queryClient = useQueryClient();
  return (cart: CartOut) => queryClient.setQueryData(queryKeys.cart, cart);
}

export interface AddToCartInput {
  priceId: number;
  quantity?: number;
  /** Extra analytics properties (e.g. the pricing page's experiment variant). */
  analytics?: Record<string, unknown>;
}

/** POST /cart/items; tracks add_to_cart on success. */
export function useAddToCart() {
  const writeCart = useWriteCart();
  return useMutation({
    mutationFn: async ({ priceId, quantity = 1 }: AddToCartInput) =>
      unwrap(await api.POST("/api/v1/cart/items", { body: { price_id: priceId, quantity } })),
    onSuccess: (cart, { priceId, quantity = 1, analytics }) => {
      writeCart(cart);
      const line = cart.items.find((item) => item.price_id === priceId);
      track("add_to_cart", {
        price_id: priceId,
        quantity,
        ...(line
          ? {
              product_id: line.product_id,
              product_slug: line.product_slug,
              price_kind: line.price_kind,
              interval: line.interval,
              unit_amount_cents: line.unit_amount_cents,
              currency: cart.currency,
            }
          : {}),
        ...analytics,
      });
    },
  });
}

/** PATCH /cart/items/{id} with a new quantity (1-100). */
export function useUpdateCartItem() {
  const writeCart = useWriteCart();
  return useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: number; quantity: number }) =>
      unwrap(await api.PATCH("/api/v1/cart/items/{item_id}", { params: { path: { item_id: itemId } }, body: { quantity } })),
    onSuccess: writeCart,
  });
}

/** DELETE /cart/items/{id}. */
export function useRemoveCartItem() {
  const writeCart = useWriteCart();
  return useMutation({
    mutationFn: async ({ itemId }: { itemId: number }) =>
      unwrap(await api.DELETE("/api/v1/cart/items/{item_id}", { params: { path: { item_id: itemId } } })),
    onSuccess: writeCart,
  });
}

/** POST /cart/discount. Fails with a specific code (discount_expired, ...) and field "code". */
export function useApplyDiscount() {
  const writeCart = useWriteCart();
  return useMutation({
    mutationFn: async ({ code }: { code: string }) => unwrap(await api.POST("/api/v1/cart/discount", { body: { code } })),
    onSuccess: writeCart,
  });
}

/** DELETE /cart/discount. */
export function useRemoveDiscount() {
  const writeCart = useWriteCart();
  return useMutation({
    mutationFn: async () => unwrap(await api.DELETE("/api/v1/cart/discount")),
    onSuccess: writeCart,
  });
}

/** Quantity bounds the API enforces (CartItemIn / CartItemUpdate). */
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 100;
