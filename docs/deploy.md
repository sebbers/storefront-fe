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
| `.github/workflows/deploy.yml` | after CI passes on main (and only if the commit is still main's tip): `fly config validate`, `fly deploy --remote-only`, then the smoke check |

## How the web app reaches the API

The browser only talks to this app; `next.config.ts` rewrites `/api/*` to `API_URL`. In
production that is `http://app.process.tillset-api.internal:8080`: the API's `app` process
group over Fly's private network (6PN), skipping a second trip through Fly's proxy so the
visitor's `Fly-Client-IP` reaches the API intact (the API's rate limits key on it).

**`API_URL` is needed at build time *and* at run time.**

- *Build time, for the `/api/*` rewrite.* `next build` evaluates `next.config.ts` and writes the
  rewrite's destination into the build output (`routes-manifest.json`); setting `API_URL` on
  the running server doesn't change the rewrite (checked: a standalone server started with a
  different `API_URL` kept proxying to the build-time one).
- *Run time, for server-side calls.* Server Components, Server Functions and Route Handlers call
  the API directly through `process.env.API_URL` (`src/lib/server-api.ts` on the foundation
  branch), which Next does not inline; without it they fall back to `http://localhost:8000`
  and every server-rendered API call fails in production while the rewrite keeps working.

So `fly.toml` passes it once, under `[build.args]`, and the Dockerfile sets the same value in
the runtime image's `ENV` (re-declaring the arg in the runtime stage). Don't add a second copy
under `[env]`; it could drift. Changing it means a redeploy, which rebuilds. Use a hostname,
not an IPv6 literal: Next's route parser fails on `http://[fdaa::3]:8080` with "Missing
parameter name".

The deploy smoke check covers the rewrite (`/api/v1/catalog/categories` through the web app).
It covers the runtime value only once the `SMOKE_SSR_PATH` / `SMOKE_SSR_EXPECT` repository
variables name a page rendered from API data (storefront-api `docs/deploy.md`, step 9); until
the storefront has such a page, check one by eye after a deploy that touches `API_URL`.

**Build-time prerendering and the API.** Fly's remote builder is not guaranteed to reach
`tillset-api.internal`. A page that fetches API data during `next build` (a `"use cache"`
component using `publicApi` that Next prerenders) would fail the build or bake in an empty
state. Keep API reads request-time or make them tolerate a build without the API.

`NEXT_PUBLIC_*` values are inlined into the browser bundle at build time too, so they would be
build args as well. None are used yet; the Dockerfile already accepts
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` for when checkout loads Stripe.js (a `pk_test_` key is
public, so it can live in `fly.toml`).

## Requirements on the app

- `output: "standalone"` in `next.config.ts`. The Docker build stops with an error naming it
  if `.next/standalone/server.js` is missing. It is on the foundation branch, not on main yet:
  merge foundation first, then this deploy branch.
- `www.tillset.com` must redirect to the apex (host-only cookies; OAuth state and the guest
  cart break on www). `src/proxy.ts` answers www requests with a 301 to `https://tillset.com`
  (same path and query), so it no longer depends on the Cloudflare redirect rule (storefront-api
  `docs/deploy.md`, step 3), which can stay as a first line.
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

Ordering with the API: a web change that needs a new API endpoint goes out after the API
deploy that adds it; nothing enforces that, the two repos deploy independently (storefront-api
`docs/deploy.md`, "Deploy order between the web app and the API").

## Try the production build locally

```sh
API_URL=http://localhost:8000 npm run build      # baked in here, for the rewrite
cp -r public .next/standalone/ 2>/dev/null; cp -r .next/static .next/standalone/.next/
API_URL=http://localhost:8000 PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js   # and here, for server-side calls
curl -s localhost:3000/api/v1/catalog/categories  # proxied to the API
```
