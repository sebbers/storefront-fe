# Tillset frontend: how it fits together

This is the guide for anyone adding pages to storefront-fe (the storefront, account and admin
tracks in particular). Read it with `AGENTS.md` (this Next.js version differs from older ones:
check `node_modules/next/dist/docs/` before using an API you remember) and the "Frontend" section
of `docs/SPEC.md` in storefront-api.

- [The request path](#the-request-path)
- [Directory map and ownership](#directory-map-and-ownership)
- [Server vs client components](#server-vs-client-components)
- [Data fetching](#data-fetching)
- [Auth](#auth)
- [Errors](#errors)
- [Forms](#forms)
- [Money and dates](#money-and-dates)
- [Lists, tables and pagination](#lists-tables-and-pagination)
- [Analytics and experiments](#analytics-and-experiments)
- [Design system](#design-system)
- [Testing](#testing)
- [How to add a page](#how-to-add-a-page)
- [Gotchas](#gotchas)

## The request path

```
browser ──► Next app (this repo) ──► FastAPI (API_URL)
            │
            ├─ src/proxy.ts     runs first on every page and /api/* request
            ├─ pages/layouts    server components; call the API with serverApi()
            └─ /api/*           rewritten to API_URL at runtime (src/proxy.ts)
```

- **The browser only talks to this app.** `/api/*` is rewritten to `API_URL`, so the API's
  httpOnly `sf_session` cookie is same-origin and there is no CORS. The proxy reads `API_URL`
  when the server runs (a `next.config.ts` rewrite would freeze the value seen by `next build`),
  so a Docker image only needs `API_URL` in its runtime environment.
- **Every call is typed.** Types come from `@sebbers/storefront-contracts` (OpenAPI schema +
  generated types). Use `api` (browser) or `serverApi()` / `publicApi` (server). A hand-written
  `fetch` to an API endpoint is a bug. If an endpoint you need isn't in the contract, stop and say
  so: the API changes first.
- **Mutations need `X-Requested-With: storefront`** (the API's CSRF check). All three clients
  send it.
- **`src/proxy.ts`** (Next 16 renamed `middleware` to `proxy`):
  1. Mints the `sf_vid` visitor cookie before anything renders, puts it on the response *and* on
     the forwarded request, so server components, the `/api` rewrite and the browser all share
     one id. The API's analytics and experiments depend on this (see `app/api/events.py` in
     storefront-api). Don't mint visitor ids anywhere else.
  2. Redirects `/account/*` and `/admin/*` to `/login?next=<path>` when there is no `sf_session`
     cookie. That's only an optimistic check; see [Auth](#auth).
  3. Forwards the rendered path as `x-tillset-pathname` (used to build `?next=`).

## Directory map and ownership

```
src/
  proxy.ts                    visitor cookie + auth redirect           foundation
  app/
    layout.tsx                root: fonts, providers, header, footer   foundation
    error.tsx, global-error.tsx, not-found.tsx                         foundation
    (shop)/                   /, /c/[slug], /p/[slug], /cart, /checkout   storefront track
    (auth)/                   /login, /register, password reset, verify   account track
    account/                  /account/*                                  account track
    admin/                    /admin/*                                    admin track
  components/
    ui/                       the kit (shadcn/ui + Tillset components)  foundation
    layout/                   header, footer, side nav, RequireUser     foundation
    brand/                    logo and wordmark                          foundation
    shop/ account/ admin/     track components                           tracks
  lib/
    api.ts server-api.ts errors.ts money.ts dates.ts auth.ts auth-server.ts
    cart.ts analytics.ts query-keys.ts redirects.ts visitor.ts constants.ts  foundation
    shop/ account/ admin/     track hooks, query keys, schemas           tracks
e2e/                          Playwright; tracks own e2e/<track>*.spec.ts
```

`ownership.toml` is the source of truth (`agentflow ownership --base main` checks it). Anything not
listed there is foundation: read-only for tracks. If you need a foundation change (a new kit
component, a helper, a fix), describe it rather than editing it. Each track may adjust its own
route-group `layout.tsx`, but must keep the session gate (`RequireUser`) and its `<Suspense>`.

## Server vs client components

**Cache Components is on** (`cacheComponents: true`), with Partial Prefetching. That changes the
rules you may know:

- Anything that reads the request (`cookies()`, `headers()`, `serverApi()`, `getCurrentUser()`,
  `searchParams`) must sit **inside a `<Suspense>` boundary**, or the build fails. Everything
  outside boundaries is prerendered into a static shell.
- Don't `await` request data at the top of a layout: it blocks the whole segment. Push it into a
  child component behind `<Suspense>` (the account/admin layouts show the pattern).
- `usePathname()` / `useSearchParams()` in a client component suspend on dynamic routes. Wrap the
  component in `<Suspense>` (see `SideNav`, `PageViewTracker`).
- Reading the clock (`Date.now()`, `new Date()`) or `Math.random()` during a server render needs
  `await connection()` first (`serverApi()` already does this), or do it in the browser.
- Public data you want cached (catalog pages) can use `"use cache"` with `publicApi`, which reads
  nothing from the request. Never call `serverApi()` inside `"use cache"`.

Which to use:

| Page | Rendering | Data |
|---|---|---|
| Catalog (`/`, `/c/*`, `/p/*`) | Server components (fast, indexable) | `publicApi` (+ `"use cache"`), or `serverApi()` behind `<Suspense>` |
| Cart, checkout | Client components | TanStack Query + `api` |
| Account, admin | Client components inside the server layout's gate | TanStack Query + `api` |

Files under `src/lib` that hold hooks are marked `"use client"` (`auth.ts`, `cart.ts`,
`analytics.ts`). Their pure helpers live in plain modules (`redirects.ts`, `money.ts`, `dates.ts`,
`errors.ts`) so server code can import them.

## Data fetching

**Browser** (`src/lib/api.ts`):

```tsx
"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

const orders = useQuery({
  queryKey: ["account", "orders"],
  queryFn: async () => unwrap(await api.GET("/api/v1/account/orders")),
});
```

- `unwrap()` returns `data` or throws an `ApiError` (so it lands in `query.error`).
- Query keys start with the area: `["shop", ...]`, `["account", ...]`, `["admin", ...]`. Shared
  keys are in `src/lib/query-keys.ts`: `me` (the user) and `cart`. Any mutation that changes the
  cart should write the returned `CartOut` into `queryKeys.cart` (every cart endpoint returns
  the recalculated cart). Login, logout and profile changes invalidate `queryKeys.me`.
- Defaults (`src/components/providers.tsx`): 30 s `staleTime`, no refetch on focus, no retries on
  4xx, two retries on network/5xx.
- Money-moving mutations (checkout, refunds, redeem) need an `Idempotency-Key` header:
  `newIdempotencyKey()` from `@/lib/api`. Create it once per attempt (checkout keeps it in
  sessionStorage, per the SPEC), not per click.

**Server** (`src/lib/server-api.ts`):

```tsx
import { Suspense } from "react";
import { serverApi } from "@/lib/server-api";
import { unwrapOrLogin } from "@/lib/auth-server";

async function RecentOrders() {
  const api = await serverApi();          // forwards cookies, UA, client IP, X-Requested-With
  // On a signed-in page, unwrapOrLogin (from @/lib/auth-server) turns a 401 into /login?next=.
  const page = await unwrapOrLogin(await api.GET("/api/v1/account/orders", { params: { query: { limit: 5 } } }));
  return <OrdersList orders={page.items} />;
}
// in the page: <Suspense fallback={<Skeleton ... />}><RecentOrders /></Suspense>
```

`serverApi()` does **not** pass the API's `Set-Cookie` back to the browser. Anything that logs
in, logs out, or creates a guest cart (the first add-to-cart) must run in the browser via `api`.

## Auth

- **Pages:** call `await requireUser()` (account) or `await requireAdmin()` (admin) from
  `src/lib/auth-server.ts` **at the top of every protected page**, and of any server data
  component that may render without its page re-running. Signed out or expired: redirect to
  `/login?next=<path>`. Signed in but not an admin on `/admin`: `forbidden()`, which renders
  `src/app/admin/forbidden.tsx` with a `noindex` tag. With Cache Components the check runs after
  the static shell has been sent, so the HTTP status stays `200` (Next's "Status codes" note in
  `loading.md`); only a check before streaming (in `src/proxy.ts`) could send a `403`. It is React-cached,
  so a page, its layout and its components share one `/auth/me` call per request.
  The account and admin layouts also gate with `RequireUser`
  (`src/components/layout/require-user.tsx`), but that is not enough on its own: layouts don't
  re-render on client-side navigation (see the Next 16 authentication guide, "Layouts and auth
  checks"), so a session that expires while the user clicks through the side nav would otherwise
  land on the error page instead of `/login`.
- **Server data on protected pages:** use `await unwrapOrLogin(await api.GET(...))` (from
  `@/lib/auth-server`) instead of `unwrap`: a 401 redirects to `/login?next=<path>` instead of
  throwing into `error.tsx`.
- **Server code** that needs the user: `await getCurrentUser()` (null when signed out; one API call
  per request however many times it's called) or `requireUser()`.
- **Client code:** `useMe()` from `@/lib/auth` gives `{ user, isSignedIn, isAdmin, isPending }`
  (`user` is null when signed out, not an error). `useLogout()` signs out, clears the query cache
  and goes home.
- **Login form** (account track): POST `/api/v1/auth/login` with `api`, then
  `queryClient.invalidateQueries({ queryKey: queryKeys.me })` and
  `queryClient.invalidateQueries({ queryKey: queryKeys.cart })` (the guest cart merges), then
  `router.replace(safeNext(searchParams.get("next")))` and `router.refresh()`. Always pass `next`
  through `safeNext()` (from `@/lib/redirects`): it rejects `//evil.com` and absolute URLs.
- The API enforces auth and roles on every call. The proxy and layouts are UX, not security.

## Errors

The API has one error shape: `{"error": {"code", "message", "field"}}`. `src/lib/errors.ts`
turns every failure into an `ApiError` with `code`, `message`, `field`, `status` and `requestId`.

- `unwrap(result)`: data or throw.
- `asApiError(anything)`: a network `TypeError` becomes `code: "network_error"`; junk bodies get a
  status-based message.
- `errorMessage(error)`: the user-facing string.
- Branch on `error.code` (e.g. `discount_expired`, `email_taken`), never on `message`.

Every page needs **loading, empty and error states** (SPEC quality bar):

```tsx
if (query.isPending) return <PageSkeleton />;                       // or a Skeleton shaped like the content
if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} isRetrying={query.isFetching} />;
if (!data.items.length) return <EmptyState title="No orders yet" description="…" action={…} />;
```

Unexpected render errors are caught by `src/app/error.tsx` (Next 16 passes `retry`, not `reset`).
A route may add its own `error.tsx` / `loading.tsx`.

## Forms

react-hook-form + zod, via `src/components/ui/form.tsx`:

```tsx
const schema = z.object({ code: z.string().trim().min(1, "Enter a code") });
const form = useZodForm(schema, { defaultValues: { code: "" } });
const redeem = useMutation({ mutationFn: (body: { code: string }) => … });

<Form form={form} onSubmit={(values) => redeem.mutateAsync(values)} apiErrors={{ fields: ["code"] }}>
  <FormRootError />
  <TextField name="code" label="Redeem code" autoComplete="off" />
  <SubmitButton pendingLabel="Redeeming…">Redeem</SubmitButton>
</Form>
```

- When `onSubmit` throws an `ApiError`, `<Form>` calls `applyApiError`: an error whose `field`
  matches an input is shown under that input (and focuses it); anything else goes to
  `<FormRootError />`. Dotted fields (`address.postal_code`) map to nested inputs. Use
  `apiErrors.fieldMap` when the API's field name differs from yours (`{ code: "discountCode" }`).
  An error whose (mapped) `field` is not a rendered input always goes to `<FormRootError />`, so
  it is never dropped silently: `<Form>` checks it against the fields mounted in the form, or
  against `apiErrors.fields` when you pass one. **Always render `<FormRootError />`.** If you call
  `applyApiError` yourself (outside `<Form>`), pass `fields` or `mountedFieldNames(form.control)`.
- `TextField` covers inputs. For other controls use `FormField` with `render`, and spread
  `controlProps` (id, aria-invalid, aria-describedby) onto the control. Labels are always
  rendered (`hideLabel` keeps them for screen readers).
- `SubmitButton` disables itself while submitting. Forms validate on blur, then on change.
- Money inputs: parse what the user typed into integer cents with a zod transform; never send a
  float to the API.

## Money and dates

- **Only** `formatMoney(cents, currency)` from `@/lib/money` (or `<Money cents currency />`)
  formats money. Amounts are integer minor units; `formatMoney` throws on a float. It knows each
  currency's minor units (JPY has none) and never does float math.
- Do arithmetic on integer cents, then format once.
- Recurring prices: `formatPrice(price)` / `<Price price showDetails />` ("$9.00 / month",
  "Billed yearly · 14-day free trial"). Also `formatInterval`, `formatIntervalShort`,
  `formatBillingCadence`, `formatTrial`.
- Dates: `<DateTime value format="date|datetime|time|month|relative" />` or `formatDate()`.
  Plain dates (`"2026-11-29"`) are calendar days and stay that day in every zone. `relative`
  switches to "3 days ago" after mount, so it never reads the clock during prerendering.

## Lists, tables and pagination

List endpoints use keyset pagination (`?after=<cursor>&limit=`), returning
`{ items, next_cursor }`, and sort with separate `sort` + `direction` params. Use
`useInfiniteQuery` with `nextCursor` / `flattenPages` from `@/lib/api`, and the helpers in
`src/components/ui/data-table.tsx`:

- `SortableTableHead` (sets `aria-sort`; `nextSort` gives the next state). The sort belongs in
  the query key: a cursor only continues the sort it came from.
- `TableLoadMore`: "Showing 50 orders" + "Load more" (no page numbers).
- `TableSkeletonRows`, `TableMessageRow` (empty/error inside the table body).

The `UI/Table` story is a working example.

## Analytics and experiments

`src/lib/analytics.ts`:

- `track(name, properties)`: event names are typed from the contract (`product_view`,
  `add_to_cart`, `checkout_started`, `pricing_view`, `signup`). Events are batched to
  `POST /api/v1/events/batch` and flushed every 2 s, at 50 events, and on page hide/unload with
  `fetch(..., { keepalive: true })`. (Not `sendBeacon`: it can't send the CSRF header.)
- **`page_view` is automatic** (`PageViewTracker` in the root providers, once per route). Don't
  track it yourself. `order_paid` is recorded by the server.
- `useExperiment(key)`: `variant` is `undefined` while loading and `null` on error. Render a
  skeleton while undefined, and the control for null, so the page never flips variants.

## Design system

- Tokens: `src/app/globals.css`. Navy `#0F1B2D` is `primary` in light mode; teal `#2DD4BF` is
  `primary` in dark mode and `highlight` in both. Extra semantic tokens: `brand`, `highlight`,
  `success`, `warning`, `info` (each with `-foreground`). Use semantic classes (`bg-primary`,
  `text-muted-foreground`), not raw palette classes, so dark mode works.
- Dark mode: the `.dark` class on `<html>`, set before first paint by `themeScript` and changed
  with `useTheme()` / `setTheme()` from `@/components/theme` (no next-themes).
- Type: Geist Sans and Geist Mono (`font-mono` for keys and codes). Headings get `font-heading`
  and tight tracking from the base layer.
- Kit (`src/components/ui`): shadcn/ui on Base UI (`base-nova`), so composition uses the
  `render` prop, not `asChild`: `<DialogTrigger render={<Button variant="outline" />}>Open</DialogTrigger>`,
  `<DropdownMenuItem render={<Link href="/x" />}>`. Tillset additions: `form`, `money`,
  `date-time`, `empty-state`, `error-state`, `page-header`, `stat-card`, `copy-button`
  (`CopyButton`, `CopyableCode` for license keys), `data-table`. Badge and Alert have `success`,
  `warning` and `info` variants for statuses.
- New kit component: `npx shadcn@latest add <name>` adds it to `src/components/ui` (foundation, so
  ask), then give it a story.
- **Storybook:** `npm run storybook` (port 6006), `npm run build-storybook` (CI runs it). Every
  kit component has a story; the toolbar switches light/dark; the a11y addon reports axe
  violations as errors. Add a story with every new kit component.

Layout conventions: page content uses `PageHeader` (one `h1`) at the top. The root layout owns
the single `<main id="main">` landmark (pages and layouts use `div`/`section` inside it) and the
skip link. Store pages are `max-w-7xl` with `px-4 sm:px-6` gutters (the `(shop)` layout does it).

## Testing

- **Unit/component:** Vitest + Testing Library + jsdom. `npm run test` (or `npm run test:watch`).
  Tests sit next to the code as `*.test.ts(x)`. `test/utils.tsx` has `renderWithQuery`,
  `testQueryClient` and `jsonResponse`. Mock the network with `vi.stubGlobal("fetch", …)`: the
  `api` client looks `fetch` up on every call. `server-only` is stubbed in tests; mock
  `next/headers` when testing server helpers (see `server-api.test.ts`). Use the
  `// @vitest-environment node` docblock for proxy/server tests.
- **E2E:** Playwright, `npm run e2e`. `playwright.config.ts` starts `next dev` (or reuses one on
  `E2E_PORT`, default 3100); in CI it builds and runs `next start`. Projects: desktop Chrome and
  a Pixel 7. `PW_CHANNEL=chrome` uses an installed Chrome instead of Playwright's own build
  (otherwise run `npx playwright install chromium` once). Flow tests need storefront-api running:
  set `API_URL`. Name specs `e2e/<track>*.spec.ts`.
- **Before each commit:** `npm run lint && npm run typecheck && npm run test && npm run build`
  (`npm run check` runs all four).

Running the whole stack locally (use your own database and ports):

```sh
# API (in storefront-api)
createdb -p 5433 storefront_fe_me
export DATABASE_URL=postgresql+psycopg://localhost:5433/storefront_fe_me
uv run alembic upgrade head && uv run python -m scripts.seed
uv run python -m scripts.create_admin --email admin@example.com --password 'admin-password-123'
uv run uvicorn app.main:app --port 8101
# Web (here)
API_URL=http://localhost:8101 npm run dev -- --port 3101
```

Seeded customers: `alice@example.com` / `bob@example.com`, password `demo-password-1234`.

## How to add a page

Example: the account track adds `/account/orders`.

1. **Route:** `src/app/account/orders/page.tsx`. The account layout shows the side nav; the page
   starts with `await requireUser()` (admin pages: `await requireAdmin()`), see [Auth](#auth).
   Set `export const metadata = { title: "Orders" }` (the root template adds "· Tillset").
2. **Data:** a hook in `src/lib/account/orders.ts` (`useInfiniteQuery`, key
   `["account", "orders"]`, `unwrap(await api.GET(...))`). Types come from the contract:
   `Schema<"OrderSummaryOut">`; never hand-write response types.
3. **UI:** a client component in `src/components/account/orders-table.tsx` using the kit:
   `PageHeader`, table helpers, `Money`, `DateTime`, `Badge` for status, and the three states
   (`PageSkeleton`/skeleton rows, `EmptyState`, `ErrorState`).
4. **Mutations:** `useMutation` + `unwrap`; update or invalidate the affected query keys; toast
   with `toast.success(...)` from `sonner` for actions that don't navigate.
5. **Tests:** a Vitest test for any logic (mapping, formatting, state); a Playwright spec
   (`e2e/account-orders.spec.ts`) for the flow if it matters.
6. **Check:** `npm run check`, look at it in light and dark mode and at phone width, tab through it
   with the keyboard.

A server-rendered catalog page is the same, except the page is a server component that fetches
with `publicApi`/`serverApi()` inside `<Suspense>`, and interactive parts (add to cart) are
small client components.

## Gotchas

- **Next 16:** `middleware.ts` is `proxy.ts`; error boundaries get `retry()`; `params` and
  `searchParams` are promises; typed `PageProps<"/route">` / `LayoutProps<"/route">` come from
  `next typegen` (part of `npm run typecheck`). Read the docs in `node_modules/next/dist/docs/`.
- **Set-Cookie through the rewrite:** cookies the API sets (`sf_session`, `sf_cart`) reach the
  browser only through browser calls to `/api/*`, never from `serverApi()`.
- **`"use client"` modules export references, not values,** to server code. Constants a server
  component needs go in a plain module (see `theme-script.ts` vs `theme.tsx`).
- **Hydration:** don't render locale/zone-dependent text from the clock on the server; use
  `<DateTime>`.
- **Images:** `next/image` allows `picsum.photos` (seed data). Add other hosts in
  `next.config.ts` (foundation).
- **Installing packages:** npm 10.9 can crash resolving vitest's peer set ("Cannot read properties
  of null (reading 'edgesOut')"). If it does, install with `npx npm@11 install …`. `npm ci` is
  fine on npm 10.
