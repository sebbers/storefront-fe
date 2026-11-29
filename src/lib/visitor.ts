/**
 * The anonymous visitor id (sf_vid). Contract with the API (app/api/events.py in storefront-api):
 * the frontend mints it before the first API call of a visit, 128 random bits as URL-safe
 * base64, matching ^[A-Za-z0-9_-]{16,64}$; path=/, SameSite=Lax, one year, readable by JS.
 * src/proxy.ts is the one place that mints it.
 */

export const VISITOR_COOKIE = "sf_vid";
export const VISITOR_COOKIE_MAX_AGE = 365 * 24 * 3600;
const VISITOR_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;

export function isValidVisitorId(value: string | null | undefined): value is string {
  return !!value && VISITOR_ID_RE.test(value);
}

/** 16 random bytes, base64url without padding: 22 characters. */
export function newVisitorId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The visitor id from document.cookie (browser only), or null. */
export function readVisitorId(cookieString: string = typeof document === "undefined" ? "" : document.cookie): string | null {
  for (const part of cookieString.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === VISITOR_COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      return isValidVisitorId(value) ? value : null;
    }
  }
  return null;
}
