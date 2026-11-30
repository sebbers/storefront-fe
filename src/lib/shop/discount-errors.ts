/**
 * Discount codes fail with a specific code (storefront-api app/services/discounts.py). The cart
 * page explains each one in plain words; an unknown code falls back to the API's own message.
 */

import { asApiError } from "@/lib/errors";

export const DISCOUNT_ERROR_MESSAGES: Record<string, string> = {
  discount_not_found: "We couldn't find that code. Check the spelling and try again.",
  discount_inactive: "That code has been switched off and can't be used any more.",
  discount_not_started: "That code isn't valid yet. Try again once the promotion starts.",
  discount_expired: "That code has expired.",
  discount_not_applicable: "That code doesn't apply to anything in your cart.",
  discount_minimum_not_met: "Your cart doesn't reach the minimum spend for that code yet. Add more to use it.",
  discount_limit_reached: "That code has been used the maximum number of times.",
  discount_customer_limit_reached: "You've already used that code as many times as it allows.",
};

/** Plain-words explanation for a discount error code, else `fallback` (the API's message). */
export function discountErrorMessage(code: string | null | undefined, fallback?: string | null): string {
  if (code && code in DISCOUNT_ERROR_MESSAGES) return DISCOUNT_ERROR_MESSAGES[code];
  return fallback || "That code can't be used right now. Try again.";
}

/** Same, for anything thrown by the apply-code mutation (an ApiError, or a network failure). */
export function discountErrorFromThrown(error: unknown): string {
  const apiError = asApiError(error);
  if (apiError.code in DISCOUNT_ERROR_MESSAGES) return DISCOUNT_ERROR_MESSAGES[apiError.code];
  return apiError.message;
}
