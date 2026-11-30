/**
 * GET /healthz: meant for the Fly health check. Answers from this server alone, without calling
 * the API, so an API outage (which the API's own /readyz reports) doesn't also take the web app
 * out of rotation. src/proxy.ts lets it through untouched (no visitor cookie, no www redirect).
 * fly.toml (deploy track) still checks /favicon.ico: switch its path only after an image with
 * this route has shipped, or the check fails and takes the app out of rotation.
 */
export function GET(): Response {
  return new Response("ok", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
