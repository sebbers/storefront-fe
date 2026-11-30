"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";
import { attemptForOrder } from "@/lib/shop/checkout-attempt";
import { shopKeys } from "@/lib/shop/query-keys";
import type { Address, OrderStatus } from "@/lib/shop/types";

/** `value`, updated only after it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Normalised address: trimmed, country upper-cased. What quote and checkout both send. */
export function normaliseAddress(address: Address): Required<Address> {
  return {
    line1: (address.line1 ?? "").trim(),
    line2: (address.line2 ?? "").trim(),
    city: (address.city ?? "").trim(),
    region: (address.region ?? "").trim().toUpperCase(),
    postal_code: (address.postal_code ?? "").trim(),
    country: (address.country ?? "US").trim().toUpperCase(),
  };
}

/**
 * POST /checkout/quote for the current cart and a billing address: live subtotal, discount, tax
 * and total. `cartVersion` (e.g. the cart's item/quantity fingerprint) is part of the key so a
 * cart change re-quotes. The previous quote stays on screen while the next one loads.
 */
export function useCheckoutQuote(address: Required<Address>, cartVersion: string, enabled = true) {
  return useQuery({
    queryKey: shopKeys.quote(`${cartVersion}#${JSON.stringify(address)}`),
    queryFn: async () => unwrap(await api.POST("/api/v1/checkout/quote", { body: { billing_address: address } })),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** POST /checkout with the attempt's Idempotency-Key. */
export function useCreateCheckout() {
  return useMutation({
    mutationFn: async ({ address, idempotencyKey }: { address: Required<Address>; idempotencyKey: string }) =>
      unwrap(
        await api.POST("/api/v1/checkout", {
          body: { billing_address: address },
          params: { header: { "Idempotency-Key": idempotencyKey } },
        }),
      ),
  });
}

/** GET /config/public (which payment provider to load). Fetched once per visit. */
export function usePublicConfig() {
  return useQuery({ queryKey: shopKeys.publicConfig, queryFn: async () => unwrap(await api.GET("/api/v1/config/public")), staleTime: Infinity, gcTime: Infinity });
}

export const ORDER_POLL_INTERVAL_MS = 1500;
/** Stop polling after about two minutes; the page then says the payment is still processing. */
export const ORDER_POLL_MAX_UPDATES = 80;

export type OrderPhase = "processing" | "paid" | "failed";

/** pending -> processing; paid and later refund states -> paid; failed / canceled -> failed. */
export function orderPhase(status: OrderStatus["status"]): OrderPhase {
  if (status === "pending") return "processing";
  if (status === "failed" || status === "canceled") return "failed";
  return "paid";
}

/** GET /checkout/orders/{number}, polled while the order is pending. */
export function useOrderStatus(number: string | null) {
  return useQuery({
    queryKey: shopKeys.orderStatus(number ?? ""),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/checkout/orders/{number}", { params: { path: { number: number ?? "" } } })),
    enabled: !!number,
    staleTime: 0,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data || orderPhase(data.status) !== "processing") return false;
      return query.state.dataUpdateCount < ORDER_POLL_MAX_UPDATES ? ORDER_POLL_INTERVAL_MS : false;
    },
    // A network blip while polling shouldn't end the wait.
    retry: (failureCount, error) => !asApiError(error).isClientError && failureCount < 5,
  });
}

/**
 * GET /checkout/orders/{number} once, without polling: what became of the order a stored
 * checkout attempt created (to offer the right next step on an empty /checkout).
 */
export function useStoredOrderStatus(number: string | null) {
  return useQuery({
    queryKey: shopKeys.orderStatus(number ?? ""),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/checkout/orders/{number}", { params: { path: { number: number ?? "" } } })),
    enabled: !!number,
    staleTime: 0,
  });
}

/** GET /account/orders/{number}: the receipt, with license keys and download links. */
export function useOrderDetail(number: string | null, status: string) {
  return useQuery({
    queryKey: shopKeys.orderDetail(number ?? "", status),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/account/orders/{number}", { params: { path: { number: number ?? "" } } })),
    enabled: !!number,
    // Keys are assigned by the fulfilment job right after payment: poll briefly until they land.
    refetchInterval: (query) =>
      query.state.data?.license_keys_pending && query.state.dataUpdateCount < 20 ? 2000 : false,
  });
}

/** How many times the order status has been fetched (to stop waiting after ORDER_POLL_MAX_UPDATES). */
export function useOrderStatusUpdateCount(number: string): number {
  const queryClient = useQueryClient();
  return queryClient.getQueryState(shopKeys.orderStatus(number))?.dataUpdateCount ?? 0;
}

const noopSubscribe = () => () => {};

/**
 * This tab's stored checkout attempt for `orderNumber` (sessionStorage): undefined during server
 * rendering and hydration, then the attempt or null. Lets a failed payment be retried.
 */
export function useAttemptForOrder(orderNumber: string): ReturnType<typeof attemptForOrder> | undefined {
  const raw = useSyncExternalStore(
    noopSubscribe,
    () => JSON.stringify(attemptForOrder(orderNumber)),
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : (JSON.parse(raw) as ReturnType<typeof attemptForOrder>)), [raw]);
}
