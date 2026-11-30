# storefront-fe

The frontend for **Tillset** ([tillset.com](https://tillset.com)): a store for digital products with license keys, subscriptions with free trials, and usage-based plans. Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind v4, shadcn/ui on Base UI, TanStack Query, and a fully typed API client.

| Repo | |
|---|---|
| [storefront-api](https://github.com/sebbers/storefront-api) | FastAPI + PostgreSQL backend; the spec and roadmap live there |
| [storefront-contracts](https://github.com/sebbers/storefront-contracts) | The OpenAPI schema and generated TypeScript types |
| **storefront-fe** (this one) | Storefront, account pages and admin console |

**Start here:** [docs/FRONTEND.md](docs/FRONTEND.md) explains how the pieces fit, the conventions (server vs client components, data fetching, forms, errors, money, analytics) and how to add a page.

## How it talks to the API

- Every call goes through a client typed by `@sebbers/storefront-contracts`: `api` in the browser (`src/lib/api.ts`), `serverApi()` / `publicApi` in server components (`src/lib/server-api.ts`). When the API changes, bumping that dependency makes TypeScript flag every caller that no longer matches.
- The browser only ever talks to this app. `/api/*` is proxied to the API (`API_URL`, default `http://localhost:8000`), so the session cookie is same-origin and there's no CORS. Server components call `API_URL` directly and forward the visitor's cookies.
- `src/proxy.ts` sets the `sf_vid` visitor cookie before any page renders (analytics and A/B tests rely on one id per visitor) and sends signed-out visitors away from `/account` and `/admin`.
- Money arrives as integer cents with a currency code and is only formatted, by one helper (`formatMoney`).

## Run it locally

Needs Node 22.12+ and [storefront-api](https://github.com/sebbers/storefront-api) running (default `:8000`; see docs/FRONTEND.md "Testing" for a full local stack).

```sh
npm install
npm run dev                # http://localhost:3000  (API_URL=http://localhost:8000 by default)
npm run storybook          # the UI kit, http://localhost:6006
```

## Checks

```sh
npm run lint && npm run typecheck && npm run test && npm run build   # or: npm run check
npm run build-storybook    # CI builds Storybook too
npm run e2e                # Playwright (starts the app; PW_CHANNEL=chrome to use an installed Chrome)
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, the production build and the Storybook build.

### After an API change

```sh
npm install github:sebbers/storefront-contracts#vX.Y.Z   # the new contract tag
npm run typecheck
```

## Deploy

`next.config.ts` builds a standalone server (`output: "standalone"`) for the Fly.io Docker image. Set `API_URL` to the API's address as seen from the web server, **at runtime** (e.g. `fly secrets set API_URL=https://api.tillset.com` or `[env]` in `fly.toml`). `src/proxy.ts` forwards `/api/*` and `serverApi()` calls the API using the runtime value, so the image doesn't need `API_URL` at build time. (The `/api` rewrite in `next.config.ts` is only a fallback and is fixed at build time; don't rely on it.)

## License

MIT
