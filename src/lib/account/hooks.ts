"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, nextCursor, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";

import { accountKeys } from "./keys";
import { pendingApi, type AccountSubscription, type PublicConfig } from "./pending-api";

export type OrderSummary = Schema<"OrderSummaryOut">;
export type OrderDetail = Schema<"OrderDetailOut">;
export type PaymentMethod = Schema<"PaymentMethodOut">;
export type Session = Schema<"SessionOut">;
export type AccountUsage = Schema<"AccountUsageOut">;

/**
 * Account data changes outside these pages (a checkout, a renewal, an admin refund), so it is
 * always stale: a page shows what is cached at once and refetches on every visit, instead of
 * keeping the app-wide 30 s staleTime and showing "no subscriptions" right after a purchase.
 */
const FRESH = { staleTime: 0 } as const;

/**
 * GET /config/public: payment provider, Stripe key, whether GitHub sign-in is on. Public and
 * rarely changes, so it is cached for the session.
 */
export function usePublicConfig() {
  return useQuery({
    queryKey: accountKeys.publicConfig,
    queryFn: async (): Promise<PublicConfig> => unwrap(await pendingApi.GET("/api/v1/config/public")),
    staleTime: Infinity,
  });
}

export function useOrders() {
  return useInfiniteQuery({
    ...FRESH,
    queryKey: accountKeys.orders,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      unwrap(await api.GET("/api/v1/account/orders", { params: { query: { after: pageParam, limit: 20 } } })),
    getNextPageParam: nextCursor,
  });
}

export function useRecentOrders(limit = 5) {
  return useQuery({
    ...FRESH,
    queryKey: [...accountKeys.recentOrders, limit],
    queryFn: async () => unwrap(await api.GET("/api/v1/account/orders", { params: { query: { limit } } })),
  });
}

export function useOrder(number: string) {
  return useQuery({
    ...FRESH,
    queryKey: accountKeys.order(number),
    queryFn: async () => unwrap(await api.GET("/api/v1/account/orders/{number}", { params: { path: { number } } })),
  });
}

export function useSubscriptions() {
  return useQuery({
    ...FRESH,
    queryKey: accountKeys.subscriptions,
    // payment_action is in the API response but not yet in contract v0.2.0 (see pending-api.ts).
    queryFn: async (): Promise<AccountSubscription[]> => unwrap(await api.GET("/api/v1/account/subscriptions")),
  });
}

export function usePaymentMethods() {
  return useQuery({
    ...FRESH,
    queryKey: accountKeys.paymentMethods,
    queryFn: async () => unwrap(await api.GET("/api/v1/account/payment-methods")),
  });
}

export function useUsage() {
  return useQuery({
    ...FRESH,
    queryKey: accountKeys.usage,
    queryFn: async () => unwrap(await api.GET("/api/v1/account/usage")),
  });
}

export function useInvoices() {
  return useInfiniteQuery({
    ...FRESH,
    queryKey: accountKeys.invoices,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      unwrap(await pendingApi.GET("/api/v1/account/invoices", { params: { query: { after: pageParam, limit: 20 } } })),
    getNextPageParam: nextCursor,
  });
}

export function useSessions() {
  return useQuery({
    ...FRESH,
    queryKey: accountKeys.sessions,
    queryFn: async () => unwrap(await api.GET("/api/v1/account/sessions")),
  });
}

/** Replace one subscription in the cached list with the API's updated copy. */
function useWriteSubscription() {
  const queryClient = useQueryClient();
  return (updated: AccountSubscription) => {
    queryClient.setQueryData<AccountSubscription[]>(accountKeys.subscriptions, (list) =>
      list?.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)),
    );
    void queryClient.invalidateQueries({ queryKey: accountKeys.subscriptions });
  };
}

export function useCancelSubscription() {
  const write = useWriteSubscription();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/api/v1/account/subscriptions/{subscription_id}/cancel", { params: { path: { subscription_id: id } } })),
    onSuccess: write,
  });
}

export function useResumeSubscription() {
  const write = useWriteSubscription();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST("/api/v1/account/subscriptions/{subscription_id}/resume", { params: { path: { subscription_id: id } } })),
    onSuccess: write,
  });
}

export function useChangeSubscriptionCard() {
  const write = useWriteSubscription();
  return useMutation({
    mutationFn: async ({ subscriptionId, paymentMethodId }: { subscriptionId: number; paymentMethodId: number }) =>
      unwrap(
        await api.PUT("/api/v1/account/subscriptions/{subscription_id}/payment-method", {
          params: { path: { subscription_id: subscriptionId } },
          body: { payment_method_id: paymentMethodId },
        }),
      ),
    onSuccess: write,
  });
}

export function useSetDefaultPaymentMethod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.POST("/api/v1/account/payment-methods/{payment_method_id}/default", { params: { path: { payment_method_id: id } } }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData<PaymentMethod[]>(accountKeys.paymentMethods, (list) =>
        list?.map((pm) => ({ ...pm, is_default: pm.id === updated.id })),
      );
    },
  });
}

export function useRemovePaymentMethod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/api/v1/account/payment-methods/{payment_method_id}", { params: { path: { payment_method_id: id } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: accountKeys.paymentMethods });
      void queryClient.invalidateQueries({ queryKey: accountKeys.subscriptions });
    },
  });
}

/** POST /account/payment-methods with a confirmed provider payment method id. */
export function useSavePaymentMethod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (providerPaymentMethodId: string) =>
      unwrap(await api.POST("/api/v1/account/payment-methods", { body: { provider_payment_method_id: providerPaymentMethodId } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: accountKeys.paymentMethods });
      // A new card while past_due triggers an immediate retry on the API side.
      void queryClient.invalidateQueries({ queryKey: accountKeys.subscriptions });
    },
  });
}

/** POST /account/payment-methods/setup-intent. One Idempotency-Key per add-card attempt. */
export async function createSetupIntent(idempotencyKey: string) {
  return unwrap(
    await api.POST("/api/v1/account/payment-methods/setup-intent", { params: { header: { "idempotency-key": idempotencyKey } } }),
  );
}

export function useResendVerification() {
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/auth/resend-verification")),
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/api/v1/account/sessions/{session_id}", { params: { path: { session_id: id } } })),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<Session[]>(accountKeys.sessions, (list) => list?.filter((s) => s.id !== id));
    },
  });
}

/** POST /account/invoices/{id}/pay. The caller owns the Idempotency-Key (one per attempt). */
export function usePayInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ invoiceId, idempotencyKey }: { invoiceId: number; idempotencyKey: string }) =>
      unwrap(
        await pendingApi.POST("/api/v1/account/invoices/{invoice_id}/pay", {
          params: { path: { invoice_id: invoiceId }, header: { "Idempotency-Key": idempotencyKey } },
        }),
      ),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: accountKeys.invoices });
      void queryClient.invalidateQueries({ queryKey: accountKeys.orders });
    },
  });
}

/** Profile, email and password changes all touch the signed-in user. */
export function useInvalidateMe() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.me });
}
