/**
 * The API's one error shape is {"error": {"code", "message", "field"}} (docs/SPEC.md "API").
 * Everything that talks to the API turns failures into an ApiError, so callers handle exactly
 * one type: show `message`, branch on `code`, and put it next to the input named by `field`.
 */

import type { components } from "@sebbers/storefront-contracts";
import type { Control, FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

export type ApiErrorBody = components["schemas"]["ErrorResponse"];
export type ApiErrorDetail = components["schemas"]["ErrorDetail"];

/** Codes the frontend itself produces when there is no API error body to read. */
export const CLIENT_ERROR_CODES = {
  network: "network_error",
  unknown: "unknown_error",
} as const;

export class ApiError extends Error {
  readonly code: string;
  readonly field: string | null;
  /** HTTP status; 0 when the request never got a response (offline, DNS, CORS). */
  readonly status: number;
  readonly requestId: string | null;

  constructor(detail: { code: string; message: string; field?: string | null }, status: number, requestId?: string | null) {
    super(detail.message);
    this.name = "ApiError";
    this.code = detail.code;
    this.field = detail.field ?? null;
    this.status = status;
    this.requestId = requestId ?? null;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }
  get isForbidden(): boolean {
    return this.status === 403;
  }
  get isNotFound(): boolean {
    return this.status === 404;
  }
  get isRateLimited(): boolean {
    return this.status === 429;
  }
  /** 4xx: retrying the same request won't help. */
  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

const STATUS_MESSAGES: Record<number, string> = {
  401: "Log in to continue",
  403: "You don't have access to this",
  404: "Not found",
  429: "Too many requests. Wait a moment and try again",
  500: "Something went wrong on our side. Try again",
  502: "The service is unavailable. Try again shortly",
  503: "The service is unavailable. Try again shortly",
  504: "The request timed out. Try again",
};

/** Build an ApiError from whatever came back: the standard body, junk, or nothing. */
export function toApiError(body: unknown, response?: Response | null): ApiError {
  const status = response?.status ?? 0;
  const requestId = response?.headers.get("x-request-id") ?? null;
  if (isApiErrorBody(body)) return new ApiError(body.error, status, requestId);
  return new ApiError(
    {
      code: status ? `http_${status}` : CLIENT_ERROR_CODES.unknown,
      message: STATUS_MESSAGES[status] ?? (status >= 500 ? STATUS_MESSAGES[500] : "Something went wrong. Try again"),
    },
    status,
    requestId,
  );
}

/** Anything thrown (ApiError, a fetch TypeError, a string) as an ApiError. */
export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof TypeError) {
    // fetch() rejects with a TypeError when the network fails.
    return new ApiError({ code: CLIENT_ERROR_CODES.network, message: "Can't reach Tillset. Check your connection and try again" }, 0);
  }
  return new ApiError({ code: CLIENT_ERROR_CODES.unknown, message: "Something went wrong. Try again" }, 0);
}

/** A user-facing message for any thrown value. */
export function errorMessage(error: unknown): string {
  return asApiError(error).message;
}

/** The result shape of every openapi-fetch call. */
export interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Unwrap an openapi-fetch result: return `data`, or throw an ApiError. Use in TanStack Query
 * functions so errors land in `query.error` / `mutation.error`:
 *
 *   queryFn: async () => unwrap(await api.GET("/api/v1/cart"))
 *
 * For 204 responses `data` is undefined; the return type says so.
 */
export function unwrap<T>(result: FetchResult<T>): T {
  if (result.error !== undefined || !result.response.ok) {
    throw toApiError(result.error, result.response);
  }
  return result.data as T;
}

export const ROOT_SERVER_ERROR = "root.server" as const;

export interface ApplyApiErrorOptions<T extends FieldValues> {
  /**
   * Form field names that are rendered. An error whose `field` is not one of these goes to the
   * form's root error instead, so it is never silently dropped (the API's 422s name paths like
   * "items.0.price_id" that may not be inputs). <Form> fills this in from the fields mounted in
   * the form when you don't pass it. When calling applyApiError yourself, pass it, or use
   * mountedFieldNames(form.control); with no list at all, any field name is trusted.
   */
  fields?: readonly FieldPath<T>[];
  /** Rename API fields to form fields, e.g. { code: "discountCode" }. */
  fieldMap?: Partial<Record<string, FieldPath<T>>>;
}

/**
 * Put an API error where the user will see it: on the field named by `error.field` (dotted
 * paths like "address.postal_code" work), else on `root.server` (render it with <FormRootError>).
 * Returns the field it was attached to, or "root.server".
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  options: ApplyApiErrorOptions<T> = {},
): FieldPath<T> | typeof ROOT_SERVER_ERROR {
  const apiError = asApiError(error);
  const mapped = apiError.field ? (options.fieldMap?.[apiError.field] ?? apiError.field) : null;
  const known = mapped && (!options.fields || (options.fields as readonly string[]).includes(mapped));
  if (mapped && known) {
    setError(mapped as FieldPath<T>, { type: "server", message: apiError.message }, { shouldFocus: true });
    return mapped as FieldPath<T>;
  }
  setError(ROOT_SERVER_ERROR as FieldPath<T>, { type: apiError.code, message: apiError.message });
  return ROOT_SERVER_ERROR;
}

/**
 * The names of the fields currently rendered in a form (registered and mounted), e.g. for
 * applyApiError's `fields`. Reads react-hook-form's internal name set; returns undefined if
 * that ever goes away, which makes applyApiError fall back to trusting the field name.
 */
export function mountedFieldNames<T extends FieldValues>(control: Control<T, unknown, unknown>): FieldPath<T>[] | undefined {
  const mount = (control as { _names?: { mount?: Iterable<string> } })._names?.mount;
  return mount ? (Array.from(mount) as FieldPath<T>[]) : undefined;
}
