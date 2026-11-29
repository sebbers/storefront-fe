# storefront-fe

The frontend for Storefront: a store for digital products and subscriptions. Next.js (App Router), TypeScript, Tailwind and shadcn/ui, with TanStack Query and a fully typed API client.

| Repo | |
|---|---|
| [storefront-api](https://github.com/sebbers/storefront-api) | FastAPI + PostgreSQL backend; the spec and roadmap live there |
| [storefront-contracts](https://github.com/sebbers/storefront-contracts) | The OpenAPI schema and generated TypeScript types |
| **storefront-fe** (this one) | Storefront pages and admin console |

## How it talks to the API

- Every call goes through `src/lib/api.ts`, an `openapi-fetch` client typed by `@sebbers/storefront-contracts`. When the API changes, bumping that dependency makes TypeScript flag every caller that no longer matches.
- The browser only ever talks to this app. `/api/*` is proxied to the API (`API_URL`, default `http://localhost:8000`), so the session cookie is same-origin and there's no CORS.
- Money arrives as integer cents with a currency code and is only formatted here.

**Status:** Phase 0 (skeleton). The catalog pages arrive in Phase 1.

## Run it locally

Needs Node 22+ and [storefront-api](https://github.com/sebbers/storefront-api) running on :8000.

```sh
npm install
npm run dev          # http://localhost:3000
npm run lint && npm run typecheck && npm run build
```

### After an API change

```sh
npm install github:sebbers/storefront-contracts#v0.2.0   # the new contract tag
npm run typecheck
```

## License

MIT
