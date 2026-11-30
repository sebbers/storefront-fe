/**
 * GET /healthz: the Fly health check (fly.toml). Answers from this server alone, without calling
 * the API, so an API outage (which the API's own /readyz reports) doesn't also take the web app
 * out of rotation. src/proxy.ts lets it through untouched (no visitor cookie, no www redirect).
 */
export function GET(): Response {
  return new Response("ok", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
