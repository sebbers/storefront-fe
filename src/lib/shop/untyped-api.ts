/**
 * TEMPORARY: endpoints the backend is adding in parallel that are not in the typed contract yet
 * (they arrive in @sebbers/storefront-contracts v0.3.0). Everything else goes through `api`.
 * When v0.3.0 lands, replace these with api.GET("/api/v1/config/public") and
 * api.POST("/api/v1/dev/fake-payments/{order_number}/...") and delete this file.
 *
 * The local types mirror the backend's response models (app/api/public_config.py, app/api/dev.py).
 */

import { CSRF_HEADERS } from "@/lib/api";
import { toApiError } from "@/lib/errors";

export interface PublicConfig {
  payment_provider: "fake" | "stripe";
  stripe_publishable_key: string | null;
  app_name: string;
  github_oauth_enabled: boolean;
}

export type FakePaymentAction = "succeed" | "fail" | "setup-succeed";

/** 200 body of POST /dev/fake-payments/{number}/{action}. Only the status is relied on. */
export interface FakePaymentResult {
  status?: string;
  order_status?: string;
  order_number?: string;
}

function origin(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

async function request<T>(method: "GET" | "POST", path: string): Promise<T> {
  const response = await globalThis.fetch(`${origin()}${path}`, {
    method,
    credentials: "same-origin",
    headers: { ...CSRF_HEADERS, Accept: "application/json" },
  });
  let body: unknown = undefined;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) throw toApiError(body, response);
  return body as T;
}

/** GET /api/v1/config/public: which payment provider to load, and its publishable key. */
export function fetchPublicConfig(): Promise<PublicConfig> {
  return request<PublicConfig>("GET", "/api/v1/config/public");
}

/** POST /api/v1/dev/fake-payments/{number}/{action}: demo mode only (fake provider, not prod). */
export function simulateFakePayment(orderNumber: string, action: FakePaymentAction): Promise<FakePaymentResult> {
  return request<FakePaymentResult>("POST", `/api/v1/dev/fake-payments/${encodeURIComponent(orderNumber)}/${action}`);
}
