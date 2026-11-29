# Deploying tillset-web

The web app runs on Fly.io as `tillset-web`, serving https://tillset.com and
https://www.tillset.com. The full runbook (architecture, costs, first deploy, DNS, rollback,
secrets, backups) is in storefront-api's
[`docs/deploy.md`](https://github.com/sebbers/storefront-api/blob/main/docs/deploy.md); this
page covers what is specific to this repo.

## Files

| File | What it does |
|---|---|
| `Dockerfile` | `npm ci`, `next build`, then a Node 22 slim image with only `.next/standalone`, `.next/static` and `public/`, running `node server.js` as the `node` user |
| `.dockerignore` | keeps `node_modules`, `.next`, `.git` and env files out of the build context |
| `fly.toml` | app `tillset-web`, region iad, one always-on machine, health check, `API_URL` build arg |
| `.github/workflows/deploy.yml` | after CI passes on main: `fly deploy --remote-only`, then the smoke check |

## How the web app reaches the API

The browser only talks to this app; `next.config.ts` rewrites `/api/*` to `API_URL`. In
production that is `http://app.process.tillset-api.internal:8080`: the API's `app` process
group over Fly's private network (6PN), skipping a second trip through Fly's proxy so the
visitor's `Fly-Client-IP` reaches the API intact (the API's rate limits key on it).

**`API_URL` is fixed at build time.** `next build` evaluates `next.config.ts` and writes the
rewrite's destination into the build output (`routes-manifest.json`); setting `API_URL` on
the running server changes nothing (checked: a standalone server started with a different
`API_URL` kept proxying to the build-time one). So `fly.toml` passes it under `[build.args]`,
and changing it means a redeploy, which rebuilds. Use a hostname, not an IPv6 literal: Next's
route parser fails on `http://[fdaa::3]:8080` with "Missing parameter name".

`NEXT_PUBLIC_*` values are inlined into the browser bundle at build time too, so they would be
build args as well. None are used yet; the Dockerfile already accepts
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` for when checkout loads Stripe.js (a `pk_test_` key is
public, so it can live in `fly.toml`).

## Requirements on the app

- `output: "standalone"` in `next.config.ts`. The Docker build stops with an error naming it
  if `.next/standalone/server.js` is missing.
- `/favicon.ico` is the health check: Next serves it without calling the API, so an API outage
  doesn't also take the web app out of rotation. (A dedicated `/healthz` route in `src/app`
  would be clearer; switch `fly.toml`'s check `path` to it once one exists.)

## Deploy by hand

```sh
fly deploy --remote-only --ha=false     # from this repo's root, after `fly auth login`
fly status -a tillset-web
fly logs -a tillset-web
```

Rollback: `fly releases -a tillset-web --image`, then
`fly deploy -a tillset-web --image <previous image> --rollback --ha=false`.

## Try the production build locally

```sh
API_URL=http://localhost:8000 npm run build      # API_URL is baked in here
cp -r public .next/standalone/ 2>/dev/null; cp -r .next/static .next/standalone/.next/
PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js
curl -s localhost:3000/api/v1/catalog/categories  # proxied to the API
```
