/**
 * Product images go through next/image. Only hosts listed in next.config.ts `images.remotePatterns`
 * can be optimised; anything else (an admin upload served from another host) is rendered
 * unoptimised rather than crashing the page. Keep this list in step with next.config.ts.
 */
const OPTIMISED_HOSTS = new Set(["picsum.photos", "fastly.picsum.photos"]);

export function canOptimiseImage(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && OPTIMISED_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
