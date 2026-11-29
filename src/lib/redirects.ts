/** Post-login redirect helpers. Pure: safe in server and client code. */

/**
 * Only same-origin paths are allowed as a post-login destination: "/account/orders" yes,
 * "//evil.com", "/\\evil.com" or "https://evil.com" no. Returns "/" for anything unsafe.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}

/** "/login?next=<path>" (or plain "/login" for the home page or an unsafe path). */
export function loginHref(next?: string | null): string {
  const safe = safeNext(next);
  return safe !== "/" ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
