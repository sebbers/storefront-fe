import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/errors";

import { DISCOUNT_ERROR_MESSAGES, discountErrorFromThrown, discountErrorMessage } from "./discount-errors";

describe("discount error mapping", () => {
  it.each([
    ["discount_not_found", /couldn't find that code/],
    ["discount_expired", /expired/],
    ["discount_minimum_not_met", /minimum spend/],
    ["discount_not_started", /isn't valid yet/],
    ["discount_not_applicable", /doesn't apply to anything in your cart/],
    ["discount_limit_reached", /maximum number of times/],
    ["discount_customer_limit_reached", /already used that code/],
    ["discount_inactive", /switched off/],
  ])("explains %s in plain words", (code, expected) => {
    expect(discountErrorMessage(code, "API text")).toMatch(expected);
  });

  it("covers every code the API documents for POST /cart/discount", () => {
    expect(Object.keys(DISCOUNT_ERROR_MESSAGES).sort()).toEqual(
      [
        "discount_customer_limit_reached",
        "discount_expired",
        "discount_inactive",
        "discount_limit_reached",
        "discount_minimum_not_met",
        "discount_not_applicable",
        "discount_not_found",
        "discount_not_started",
      ].sort(),
    );
  });

  it("falls back to the API's message for codes it doesn't know", () => {
    expect(discountErrorMessage("discount_new_rule", "Only on Tuesdays")).toBe("Only on Tuesdays");
    expect(discountErrorMessage(null)).toMatch(/can't be used/);
  });

  it("maps thrown ApiErrors and network failures", () => {
    const expired = new ApiError({ code: "discount_expired", message: "That discount code has expired", field: "code" }, 400);
    expect(discountErrorFromThrown(expired)).toBe(DISCOUNT_ERROR_MESSAGES.discount_expired);
    expect(discountErrorFromThrown(new TypeError("Failed to fetch"))).toMatch(/Can't reach Tillset/);
    const rateLimited = new ApiError({ code: "rate_limited", message: "Slow down" }, 429);
    expect(discountErrorFromThrown(rateLimited)).toBe("Slow down");
  });
});
