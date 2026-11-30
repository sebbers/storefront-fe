/** Post-login redirect helpers. Pure: safe in server and client code. */

const PROBE_ORIGIN = "http://x.invalid";
// ASCII control characters, any whitespace (the URL parser silently strips tab/CR/LF, so
// "/\t/evil.com" would become "//evil.com"), and backslashes (browsers treat "\" as "/").
const UNSAFE_CHARS = /[\u0000-\u001F\u007F\s\\]/;

/**
 * Only same-origin paths are allowed as a post-login destination: "/account/orders" yes,
 * "//evil.com", "/\\evil.com", "/\t/evil.com" or "https://evil.com" no. Returns "/" for
 * anything unsafe, otherwise the normalised path + query + hash.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || UNSAFE_CHARS.test(next)) return "/";
  let url: URL;
  try {
    url = new URL(next, PROBE_ORIGIN);
  } catch {
    return "/";
  }
  // Resolve the way a browser would and insist the result stays on our origin. Dot segments can
  // collapse into a protocol-relative path ("/.//evil.com" -> pathname "//evil.com"), so check that too.
  if (url.origin !== PROBE_ORIGIN || url.pathname.startsWith("//")) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Where to go after signing in: ?next= when it is a safe relative path, else the account. */
export function postAuthDestination(next: string | null | undefined, fallback = "/account"): string {
  if (!next) return fallback;
  return safeNext(next);
}

/** "/login?next=<path>" (or plain "/login" for the home page or an unsafe path). */
export function loginHref(next?: string | null): string {
  const safe = safeNext(next);
  return safe !== "/" ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
