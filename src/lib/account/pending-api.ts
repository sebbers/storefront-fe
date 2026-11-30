import createClient from "openapi-fetch";

import type { components } from "@sebbers/storefront-contracts";

import { CSRF_HEADERS } from "@/lib/api";

/**
 * Endpoints the API is adding in parallel (storefront-api's hardening track) that are not in
 * @sebbers/storefront-contracts v0.2.0 yet:
 *
 *   GET  /api/v1/config/public               getPublicConfig
 *   GET  /api/v1/account/invoices            listAccountInvoices
 *   POST /api/v1/account/invoices/{id}/pay   payAccountInvoice
 *   SubscriptionOut.payment_action           (3-D Secure on a renewal)
 *
 * The types below mirror the API's Pydantic models field for field, in the shape
 * openapi-typescript generates, so `pendingApi` is an openapi-fetch client like `api` and every
 * call is still typed. When contract v0.3.0 lands: delete this file, import the types with
 * `Schema<"PublicConfigOut">` etc., and switch the callers to `api` (TypeScript will list them).
 */

type ErrorResponse = components["schemas"]["ErrorResponse"];

export interface PublicConfig {
  /** "fake": no Stripe.js; payments complete through the dev fake-payment endpoints. */
  payment_provider: "fake" | "stripe";
  /** Set when payment_provider is "stripe". */
  stripe_publishable_key: string | null;
  app_name: string;
  github_oauth_enabled: boolean;
}

/** An off-session charge waiting for the customer to authenticate (3-D Secure). */
export interface PaymentAction {
  type: "requires_action";
  client_secret: string;
  order_number: string;
  amount_cents: number;
  currency: string;
}

export type AccountSubscription = components["schemas"]["SubscriptionOut"] & {
  /** Set when this period's renewal charge needs the customer to authenticate. */
  payment_action?: PaymentAction | null;
};

export interface AccountInvoice {
  id: number;
  /** Calendar month billed, YYYY-MM (UTC). */
  period: string;
  period_start: string;
  period_end: string;
  status: "open" | "paid" | "void" | "uncollectible";
  subtotal_cents: number;
  tax_cents: number;
  total_cents: number;
  currency: string;
  order_number: string | null;
  finalized_at: string | null;
  /** When the next automatic charge attempt is due (open only). */
  next_retry_at: string | null;
  /** POST /account/invoices/{id}/pay can charge it. */
  payable: boolean;
  payment_action?: PaymentAction | null;
}

export interface AccountInvoicePage {
  items: AccountInvoice[];
  next_cursor?: string | null;
}

export interface PayInvoiceResult {
  outcome: "charged" | "payment_failed" | "requires_action" | "processing";
  failure_code: string | null;
  failure_message: string | null;
  invoice: AccountInvoice;
}

type JsonContent<T> = { content: { "application/json": T } };

export interface PendingPaths {
  "/api/v1/config/public": {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    get: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never };
      requestBody?: never;
      responses: { 200: { headers: Record<string, unknown> } & JsonContent<PublicConfig> };
    };
  };
  "/api/v1/account/invoices": {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    get: {
      parameters: {
        query?: { after?: string | null; limit?: number | null };
        header?: never;
        path?: never;
        cookie?: never;
      };
      requestBody?: never;
      responses: {
        200: { headers: Record<string, unknown> } & JsonContent<AccountInvoicePage>;
        401: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
      };
    };
  };
  "/api/v1/account/invoices/{invoice_id}/pay": {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    post: {
      parameters: {
        query?: never;
        header: { "Idempotency-Key": string };
        path: { invoice_id: number };
        cookie?: never;
      };
      requestBody?: never;
      responses: {
        200: { headers: Record<string, unknown> } & JsonContent<PayInvoiceResult>;
        400: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
        401: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
        404: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
        409: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
        502: { headers: Record<string, unknown> } & JsonContent<ErrorResponse>;
      };
    };
  };
}

/** Same options as `api` (src/lib/api.ts): same origin, CSRF header, fetch looked up per call. */
export const pendingApi = createClient<PendingPaths>({
  baseUrl: typeof window === "undefined" ? "" : window.location.origin,
  credentials: "same-origin",
  headers: CSRF_HEADERS,
  fetch: (input) => globalThis.fetch(input),
});
