"use client";

import { useQuery } from "@tanstack/react-query";

import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";

export type Cart = Schema<"CartOut">;

/** GET /cart: the guest's or user's cart (an empty cart when there is none). */
export async function fetchCart(): Promise<Cart> {
  return unwrap(await api.GET("/api/v1/cart"));
}

/**
 * The current cart, shared by the header badge and the cart page. Cart mutations (in
 * src/lib/shop) should write the returned CartOut straight into this query:
 *   queryClient.setQueryData(queryKeys.cart, cart)
 * since every cart endpoint answers with the recalculated cart.
 */
export function useCart() {
  return useQuery({ queryKey: queryKeys.cart, queryFn: fetchCart, staleTime: 30_000 });
}
