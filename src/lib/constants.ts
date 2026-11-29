/** Names shared by the proxy, server helpers and client code. */

/** The API's httpOnly session cookie. JS can't read it; the proxy only checks it exists. */
export const SESSION_COOKIE = "sf_session";

/** Request header src/proxy.ts sets on every forwarded request: the path (+ query) being rendered. */
export const PATHNAME_HEADER = "x-tillset-pathname";

export const SITE_NAME = "Tillset";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tillset.com";
