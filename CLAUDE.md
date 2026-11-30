# storefront-fe

The Next.js frontend for Tillset ("Storefront" in code): the storefront pages, account pages and
the admin console. Per the project roadmap, the frontend is agent-written: read every diff before
committing.

- **Read first:** `AGENTS.md` (this Next.js version differs from older ones; check
  `node_modules/next/dist/docs/` before using an API) and `docs/FRONTEND.md` (architecture,
  conventions, how to add a page).
- What to build: `docs/SPEC.md` and `docs/ROADMAP.md` in
  [storefront-api](https://github.com/sebbers/storefront-api) (the frontend tasks are labelled AGENT).
- API types come from `@sebbers/storefront-contracts`. Never hand-write request or response types;
  call the backend only through `api` (`src/lib/api.ts`) or `serverApi()` / `publicApi`
  (`src/lib/server-api.ts`). If an endpoint you need isn't in the contract, stop and say so: the
  API changes first.
- The browser only talks to this app: `/api/*` is proxied to the API (`API_URL`, read at runtime
  by `src/proxy.ts`), so cookies are same-origin and there is no CORS. Protected pages call
  `requireUser()` / `requireAdmin()` themselves (layouts don't re-run on client navigation). `src/proxy.ts` owns the `sf_vid` visitor cookie; never mint
  visitor ids elsewhere.
- Money arrives as integer cents with a currency. Format it only with `formatMoney` / `<Money>`
  (`src/lib/money.ts`); never do arithmetic on it with floats.
- Errors: one `ApiError` type (`src/lib/errors.ts`); show `error.message`, branch on `error.code`,
  and put field errors next to the field (`<Form>` does this). Every page has loading, empty and
  error states.
- Cache Components is on: request-time reads (`cookies()`, `headers()`, `serverApi()`) go inside
  `<Suspense>`.
- Parallel tracks own the paths in `ownership.toml`; everything else is shared foundation.
- Before each commit: `npm run lint && npm run typecheck && npm run test && npm run build`
  (`npm run check`). Kit components need a Storybook story (`npm run build-storybook` runs in CI).
