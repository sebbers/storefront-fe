import { describe, expect, it, vi } from "vitest";

import { jsonResponse } from "../../test/utils";

import { ApiError, applyApiError, asApiError, errorMessage, isApiErrorBody, mountedFieldNames, toApiError, unwrap } from "./errors";

const body = (code: string, message: string, field: string | null = null) => ({ error: { code, message, field } });

describe("toApiError", () => {
  it("reads the API's error shape", () => {
    const response = jsonResponse({}, 409, { "x-request-id": "req-123" });
    const error = toApiError(body("email_taken", "That email already has an account", "email"), response);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("email_taken");
    expect(error.message).toBe("That email already has an account");
    expect(error.field).toBe("email");
    expect(error.status).toBe(409);
    expect(error.requestId).toBe("req-123");
    expect(error.isClientError).toBe(true);
  });

  it("falls back to a status message when the body isn't the shape", () => {
    const error = toApiError("<html>Bad gateway</html>", jsonResponse({}, 502));
    expect(error.code).toBe("http_502");
    expect(error.message).toMatch(/unavailable/);
    expect(error.isClientError).toBe(false);
  });

  it("recognises the shape strictly", () => {
    expect(isApiErrorBody(body("x", "y"))).toBe(true);
    expect(isApiErrorBody({ error: "nope" })).toBe(false);
    expect(isApiErrorBody({ detail: [] })).toBe(false);
    expect(isApiErrorBody(null)).toBe(false);
  });
});

describe("asApiError / errorMessage", () => {
  it("maps fetch's TypeError to a network error", () => {
    const error = asApiError(new TypeError("Failed to fetch"));
    expect(error.code).toBe("network_error");
    expect(error.status).toBe(0);
    expect(errorMessage(new TypeError("Failed to fetch"))).toMatch(/connection/);
  });

  it("passes ApiErrors through and wraps anything else", () => {
    const original = new ApiError({ code: "a", message: "b" }, 400);
    expect(asApiError(original)).toBe(original);
    expect(asApiError("boom").code).toBe("unknown_error");
  });
});

describe("unwrap", () => {
  it("returns data on success", () => {
    expect(unwrap({ data: { id: 1 }, response: jsonResponse({ id: 1 }) })).toEqual({ id: 1 });
  });

  it("returns undefined for 204", () => {
    expect(unwrap({ data: undefined, response: new Response(null, { status: 204 }) })).toBeUndefined();
  });

  it("throws an ApiError on failure", () => {
    const run = () => unwrap({ error: body("discount_expired", "This code has expired", "code"), response: jsonResponse({}, 400) });
    expect(run).toThrow(ApiError);
    try {
      run();
    } catch (e) {
      expect((e as ApiError).code).toBe("discount_expired");
      expect((e as ApiError).field).toBe("code");
    }
  });
});

describe("applyApiError", () => {
  const apiError = (field: string | null) => toApiError(body("invalid", "Bad value", field), jsonResponse({}, 422));

  it("puts a field error on that field and focuses it", () => {
    const setError = vi.fn();
    expect(applyApiError(apiError("email"), setError)).toBe("email");
    expect(setError).toHaveBeenCalledWith("email", { type: "server", message: "Bad value" }, { shouldFocus: true });
  });

  it("supports dotted paths for nested fields", () => {
    const setError = vi.fn();
    applyApiError(apiError("address.postal_code"), setError);
    expect(setError.mock.calls[0][0]).toBe("address.postal_code");
  });

  it("renames API fields through fieldMap", () => {
    const setError = vi.fn();
    applyApiError(apiError("code"), setError, { fieldMap: { code: "discountCode" } });
    expect(setError.mock.calls[0][0]).toBe("discountCode");
  });

  it("sends unknown fields and field-less errors to root.server", () => {
    const setError = vi.fn();
    expect(applyApiError(apiError("price_id"), setError, { fields: ["email"] })).toBe("root.server");
    expect(setError).toHaveBeenCalledWith("root.server", { type: "invalid", message: "Bad value" });
    setError.mockClear();
    expect(applyApiError(apiError(null), setError)).toBe("root.server");
  });

  it("handles network failures as a root error", () => {
    const setError = vi.fn();
    applyApiError(new TypeError("Failed to fetch"), setError);
    expect(setError.mock.calls[0][0]).toBe("root.server");
    expect(setError.mock.calls[0][1].message).toMatch(/connection/);
  });
});

describe("mountedFieldNames", () => {
  it("reads react-hook-form's mounted name set", () => {
    const control = { _names: { mount: new Set(["email", "address.postal_code"]) } };
    expect(mountedFieldNames(control as never)).toEqual(["email", "address.postal_code"]);
  });

  it("returns undefined when the internals are missing", () => {
    expect(mountedFieldNames({} as never)).toBeUndefined();
  });
});
