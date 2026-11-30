/**
 * One Idempotency-Key per checkout attempt, kept in sessionStorage (SPEC "Pages" > /checkout).
 *
 * An attempt is "this cart, to this billing address". Clicking Pay twice, a network retry or a
 * reload reuses the key, so the API replays the same order instead of creating a second one.
 * Changing the cart or the address starts a new attempt (the API would refuse the old key with
 * idempotency_key_reused, since the body differs). The attempt ends when the order is paid or
 * when the API says the order behind the key was canceled.
 */

import { newIdempotencyKey } from "@/lib/api";
import type { Address, CartOut } from "@/lib/shop/types";

export const ATTEMPT_STORAGE_KEY = "tillset:checkout-attempt";

interface StoredAttempt {
  key: string;
  fingerprint: string;
  /** Set once POST /checkout succeeded: lets a failed payment be retried on the same order. */
  orderNumber?: string;
  address?: Required<Address>;
}

/** Anything that changes the POST /checkout request body or what it charges. */
export function attemptFingerprint(cart: Pick<CartOut, "items" | "discount_code">, address: Address): string {
  const items = cart.items
    .map((item) => `${item.price_id}x${item.quantity}`)
    .sort()
    .join(",");
  const addr = [address.line1, address.line2, address.city, address.region, address.postal_code, address.country]
    .map((part) => (part ?? "").trim().toLowerCase())
    .join("|");
  return `${items}#${cart.discount_code ?? ""}#${addr}`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage disabled (privacy mode): fall back to one key per page load
  }
}

let memoryAttempt: StoredAttempt | null = null;

function read(store: Storage | null): StoredAttempt | null {
  if (!store) return memoryAttempt;
  try {
    const raw = store.getItem(ATTEMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAttempt>;
    if (typeof parsed.key !== "string" || typeof parsed.fingerprint !== "string") return null;
    return {
      key: parsed.key,
      fingerprint: parsed.fingerprint,
      ...(typeof parsed.orderNumber === "string" && parsed.address && typeof parsed.address === "object"
        ? { orderNumber: parsed.orderNumber, address: parsed.address }
        : {}),
    };
  } catch {
    return null;
  }
}

function write(store: Storage | null, attempt: StoredAttempt): void {
  memoryAttempt = attempt;
  try {
    store?.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
  } catch {
    // quota or disabled storage: the in-memory copy still covers this page
  }
}

/**
 * The key for this attempt: the stored one if the fingerprint matches and that key hasn't created
 * an order yet, else a new one (stored). Once a key has an order, the cart behind it is converted:
 * a later checkout of an identical new cart is a new attempt, otherwise the API would replay the
 * old order (the request hash covers only the billing address) and leave the new cart unconverted.
 * Retrying the old order's payment goes through attemptForOrder, which still has its key.
 */
export function attemptKey(fingerprint: string, store: Storage | null = storage()): string {
  const current = read(store);
  if (current && current.fingerprint === fingerprint && !current.orderNumber) return current.key;
  const next = { key: newIdempotencyKey(), fingerprint };
  write(store, next);
  return next.key;
}

/**
 * Record which order this attempt created, and the exact address sent. Retrying the payment
 * later (after a decline) replays POST /checkout with the same key and body: the API answers
 * with the same order and client_secret instead of a new order (the cart is converted by then).
 */
export function rememberAttemptOrder(key: string, orderNumber: string, address: Required<Address>, store: Storage | null = storage()): void {
  const current = read(store);
  if (!current || current.key !== key) return;
  write(store, { ...current, orderNumber, address });
}

/** The key and address that created `orderNumber` in this tab, if any. */
export function attemptForOrder(
  orderNumber: string,
  store: Storage | null = storage(),
): { key: string; address: Required<Address> } | null {
  const current = read(store);
  return current?.orderNumber === orderNumber && current.address ? { key: current.key, address: current.address } : null;
}

/** The order the stored attempt created and hasn't seen paid yet (to offer resuming it), if any. */
export function pendingAttemptOrder(store: Storage | null = storage()): string | null {
  return read(store)?.orderNumber ?? null;
}

/** End the attempt: the order was paid, or the API canceled the order behind the key. */
export function clearAttempt(store: Storage | null = storage()): void {
  memoryAttempt = null;
  try {
    store?.removeItem(ATTEMPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** API error codes after which the stored key must not be reused. */
export const NEW_ATTEMPT_CODES = new Set(["order_canceled", "idempotency_key_reused"]);
