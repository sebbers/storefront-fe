# storefront-fe

The Next.js frontend for Storefront: the storefront pages and the admin console. Per the
project roadmap, the frontend is agent-written: read every diff before committing.

- What to build: `docs/SPEC.md` and `docs/ROADMAP.md` in
  [storefront-api](https://github.com/sebbers/storefront-api) (the frontend tasks are labelled AGENT).
- API types come from `@sebbers/storefront-contracts`. Never hand-write request or response types;
  call the backend only through `src/lib/api.ts`. If an endpoint you need isn't in the contract,
  stop and say so: the API changes first.
- The browser only talks to this app: `/api/*` is proxied to the API (`API_URL`), so cookies are
  same-origin and there is no CORS.
- Money arrives as integer cents with a currency. Format it for display; never do arithmetic on
  it with floats.
- Read `AGENTS.md` before writing Next.js code: this Next version differs from older ones.
