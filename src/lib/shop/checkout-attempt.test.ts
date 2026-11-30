import { beforeEach, describe, expect, it } from "vitest";

import {
  attemptFingerprint,
  attemptForOrder,
  attemptKey,
  clearAttempt,
  pendingAttemptOrder,
  rememberAttemptOrder,
} from "./checkout-attempt";
import { cart, cartItem } from "./test-fixtures";

const address = { line1: "1 Main St", line2: "", city: "Austin", region: "TX", postal_code: "78701", country: "US" };

describe("checkout attempt (one Idempotency-Key per attempt)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearAttempt();
  });

  it("reuses the key for the same cart and address (double click, retry, reload)", () => {
    const fp = attemptFingerprint(cart(), address);
    const first = attemptKey(fp);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(attemptKey(fp)).toBe(first);
    expect(attemptKey(attemptFingerprint(cart(), { ...address, city: " austin " }))).toBe(first);
  });

  it("starts a new attempt when the cart or the address changes", () => {
    const first = attemptKey(attemptFingerprint(cart(), address));
    const moreItems = attemptKey(attemptFingerprint(cart({ items: [cartItem({ quantity: 2 })] }), address));
    expect(moreItems).not.toBe(first);
    const moved = attemptKey(attemptFingerprint(cart({ items: [cartItem({ quantity: 2 })] }), { ...address, postal_code: "10001" }));
    expect(moved).not.toBe(moreItems);
  });

  it("keeps the key in sessionStorage and forgets it when cleared", () => {
    const key = attemptKey("fp");
    expect(window.sessionStorage.getItem("tillset:checkout-attempt")).toContain(key);
    clearAttempt();
    expect(window.sessionStorage.getItem("tillset:checkout-attempt")).toBeNull();
    expect(attemptKey("fp")).not.toBe(key);
  });

  it("remembers the order for a payment retry", () => {
    const key = attemptKey("fp");
    rememberAttemptOrder(key, "SF-10042", address);
    expect(attemptForOrder("SF-10042")).toEqual({ key, address });
    expect(attemptForOrder("SF-99999")).toBeNull();
    rememberAttemptOrder("another-key", "SF-1", address);
    expect(attemptForOrder("SF-1")).toBeNull();
  });

  it("mints a new key once the stored key has created an order (same cart and address again)", () => {
    const fp = attemptFingerprint(cart(), address);
    const first = attemptKey(fp);
    rememberAttemptOrder(first, "SF-10042", address);
    expect(pendingAttemptOrder()).toBe("SF-10042");
    const second = attemptKey(fp);
    expect(second).not.toBe(first);
    // the new attempt has no order yet, and is reused until it does
    expect(pendingAttemptOrder()).toBeNull();
    expect(attemptKey(fp)).toBe(second);
  });
});
