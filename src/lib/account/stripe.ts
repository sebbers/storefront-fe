"use client";

import { loadStripe, type Stripe } from "@stripe/stripe-js";

import { ApiError } from "@/lib/errors";

import type { PublicConfig } from "./pending-api";

const loaded = new Map<string, Promise<Stripe | null>>();

/** Stripe.js for the configured publishable key, loaded once per key. */
export function getStripe(config: PublicConfig): Promise<Stripe | null> {
  const key = config.stripe_publishable_key;
  if (config.payment_provider !== "stripe" || !key) return Promise.resolve(null);
  let promise = loaded.get(key);
  if (!promise) {
    promise = loadStripe(key);
    loaded.set(key, promise);
  }
  return promise;
}

/** A Stripe.js error as our one error type, so forms and toasts handle it like an API error. */
export function stripeError(error: { code?: string; message?: string; type?: string }): ApiError {
  return new ApiError(
    { code: error.code ?? error.type ?? "stripe_error", message: error.message ?? "Your card couldn't be confirmed. Try again" },
    0,
  );
}

/**
 * Run 3-D Secure for an off-session charge (a renewal or invoice payment_action). Resolves when
 * Stripe reports the payment done; the API learns about it from the webhook.
 */
export async function authenticatePayment(config: PublicConfig, clientSecret: string): Promise<void> {
  const stripe = await getStripe(config);
  if (!stripe) throw new ApiError({ code: "stripe_unavailable", message: "Card authentication isn't available right now" }, 0);
  const result = await stripe.confirmCardPayment(clientSecret);
  if (result.error) throw stripeError(result.error);
}
