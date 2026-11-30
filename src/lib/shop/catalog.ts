import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";

import { toApiError } from "@/lib/errors";
import { publicApi } from "@/lib/server-api";
import type { Category, ProductDetail, ProductSummary } from "@/lib/shop/types";

/**
 * Catalog reads for the server-rendered store pages, cached with "use cache" (ISR under Cache
 * Components): public, cookie-less data through `publicApi`.
 *
 * - Answers (including a product's 404) are cached with the "minutes" profile: served from
 *   cache, refreshed in the background at most once a minute, dropped after an hour without
 *   traffic. Entries are tagged, so an admin change can be pushed out at once with
 *   revalidateTag("catalog") or revalidateTag(`product:${slug}`).
 * - Failures (API down, 5xx) get the "seconds" lifetime (too short to prerender), and outside
 *   the cache scope `connection()` turns the caller into request-time work. A build without the
 *   API therefore ships a loading shell (not a baked-in error), and requests retry until the API
 *   answers.
 */

export const CATALOG_TAG = "catalog";

/**
 * Cache Components needs generateStaticParams to return at least one param. When the API can't be
 * reached at build time, the dynamic routes get this placeholder instead: it is answered with
 * notFound() without calling the API, and every real slug renders on first request and is then
 * cached (ISR).
 */
export const PLACEHOLDER_SLUG = "__tillset_build_placeholder__";

export type CatalogResult<T> = { ok: true; data: T } | { ok: false; notFound: boolean; message: string };

const UNAVAILABLE = "The catalog is unavailable right now. Try again in a moment.";
const NOT_FOUND: CatalogResult<never> = { ok: false, notFound: true, message: "Not found" };

/** What a cached read returns: data, null (not found), or "unavailable" (never thrown: see below). */
type Cached<T> = { data: T | null } | { unavailable: true };

/**
 * Inside a "use cache" scope a thrown error aborts the prerender (and the build), so cached reads
 * catch their own failures, give that entry the shortest lifetime ("seconds", which also keeps it
 * out of prerenders) and report "unavailable".
 */
async function guard<T>(read: () => Promise<T | null>): Promise<Cached<T>> {
  try {
    const data = await read();
    cacheLife("minutes");
    return { data };
  } catch {
    cacheLife("seconds");
    return { unavailable: true };
  }
}

async function settle<T>(read: () => Promise<Cached<T>>): Promise<CatalogResult<T>> {
  const result = await read();
  if ("unavailable" in result) {
    await connection(); // never prerender an outage: render this at request time instead
    return { ok: false, notFound: false, message: UNAVAILABLE };
  }
  return result.data === null ? NOT_FOUND : { ok: true, data: result.data };
}

/** Product listing pages are fetched until exhausted, with a hard cap so a bad cursor can't loop. */
const PAGE_LIMIT = 100;
const MAX_PAGES = 20;

async function fetchCategories(): Promise<Category[]> {
  const result = await publicApi.GET("/api/v1/catalog/categories");
  if (!result.response.ok || !result.data) throw toApiError(result.error, result.response);
  return result.data;
}

async function cachedCategories(): Promise<Cached<Category[]>> {
  "use cache";
  cacheTag(CATALOG_TAG, "categories");
  return guard(fetchCategories);
}

async function cachedProducts(category: string | null): Promise<Cached<ProductSummary[]>> {
  "use cache";
  cacheTag(CATALOG_TAG, category ? `category:${category}` : "products");
  return guard(() => fetchProducts(category));
}

async function fetchProducts(category: string | null): Promise<ProductSummary[]> {
  const items: ProductSummary[] = [];
  let after: string | null = null;
  for (let n = 0; n < MAX_PAGES; n++) {
    const query = { category, after, limit: PAGE_LIMIT };
    const result = await publicApi.GET("/api/v1/catalog/products", { params: { query } });
    if (!result.response.ok || !result.data) throw toApiError(result.error, result.response);
    const page: { items: ProductSummary[]; next_cursor?: string | null } = result.data;
    items.push(...page.items);
    after = page.next_cursor ?? null;
    if (!after) break;
  }
  return items;
}

/** null for an unknown, draft or archived product (cached like any answer). */
async function cachedProduct(slug: string): Promise<Cached<ProductDetail>> {
  "use cache";
  cacheTag(CATALOG_TAG, `product:${slug}`);
  return guard(() => fetchProduct(slug));
}

async function fetchProduct(slug: string): Promise<ProductDetail | null> {
  if (slug === PLACEHOLDER_SLUG) return null;
  const result = await publicApi.GET("/api/v1/catalog/products/{slug}", { params: { path: { slug } } });
  if (result.response.status === 404) return null;
  if (!result.response.ok || !result.data) throw toApiError(result.error, result.response);
  return result.data;
}

/** Every category, by position, with its count of active products. */
export function getCategories(): Promise<CatalogResult<Category[]>> {
  return settle(cachedCategories);
}

/** Active products (optionally in one category), all pages, sorted by name by the API. */
export function getProducts(category?: string): Promise<CatalogResult<ProductSummary[]>> {
  return settle(() => cachedProducts(category ?? null));
}

/** One active product. Draft, archived and unknown slugs are `notFound`. */
export function getProduct(slug: string): Promise<CatalogResult<ProductDetail>> {
  return settle(() => cachedProduct(slug));
}

/** A category by slug, from the cached category list (there is no single-category endpoint). */
export async function getCategory(slug: string): Promise<CatalogResult<Category>> {
  if (slug === PLACEHOLDER_SLUG) return NOT_FOUND;
  const categories = await getCategories();
  if (!categories.ok) return categories;
  const category = categories.data.find((c) => c.slug === slug);
  return category ? { ok: true, data: category } : NOT_FOUND;
}

/**
 * Params for generateStaticParams: the slugs the API lists, or the placeholder when it can't be
 * reached (a build without the API).
 */
export async function staticSlugs(kind: "products" | "categories"): Promise<{ slug: string }[]> {
  const result = kind === "products" ? await cachedProducts(null) : await cachedCategories();
  const items: { slug: string; product_count?: number }[] = "unavailable" in result ? [] : (result.data ?? []);
  const slugs = items.filter((i) => i.product_count === undefined || i.product_count > 0).map((i) => ({ slug: i.slug }));
  return slugs.length ? slugs : [{ slug: PLACEHOLDER_SLUG }];
}
