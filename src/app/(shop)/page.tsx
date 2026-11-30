import { ArrowRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { CatalogError, ProductGridSkeleton } from "@/components/shop/catalog-states";
import { CategoryNav } from "@/components/shop/category-nav";
import { ProductGrid } from "@/components/shop/product-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_NAME } from "@/lib/constants";
import { getCategories, getProducts } from "@/lib/shop/catalog";
import { featuredProducts } from "@/lib/shop/featured";
import { categoryPath } from "@/lib/shop/seo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: `${SITE_NAME}: software, subscriptions and usage-based plans` },
};

/** Home: hero, category pills, featured products and a category directory. */
export default function HomePage() {
  return (
    <div className="flex flex-col gap-12">
      <section className="overflow-hidden rounded-2xl bg-brand px-6 py-14 text-brand-foreground sm:px-12 sm:py-20">
        <p className="mb-3 inline-flex rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-highlight-foreground">
          Instant delivery
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold sm:text-5xl">Software, subscriptions and usage-based plans.</h1>
        <p className="mt-4 max-w-xl text-base text-white/75 sm:text-lg">
          License keys the moment you pay, subscriptions with free trials, and plans that bill for what you use.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="#featured"
            className="inline-flex h-10 items-center rounded-lg bg-highlight px-4 text-sm font-medium text-highlight-foreground transition-colors outline-none hover:bg-highlight/90 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Browse products
          </Link>
          <Link
            href="/pricing"
            className="inline-flex h-10 items-center rounded-lg border border-white/30 px-4 text-sm font-medium text-brand-foreground transition-colors outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            See subscription plans
          </Link>
        </div>
      </section>
      <Suspense fallback={<HomeCatalogSkeleton />}>
        <HomeCatalog />
      </Suspense>
    </div>
  );
}

async function HomeCatalog() {
  // Sequential on purpose: a failed read switches to request-time rendering (connection()),
  // which must not cut off a cached read still in flight during prerendering. Both are cached.
  const products = await getProducts();
  if (!products.ok) return <CatalogError message={products.message} />;
  const categories = await getCategories();
  const featured = featuredProducts(products.data, 8);
  const categoryList = categories.ok ? categories.data.filter((c) => c.product_count > 0) : [];
  return (
    <>
      <section aria-labelledby="featured" className="flex scroll-mt-20 flex-col gap-5">
        <div className="flex flex-col gap-4">
          <div>
            <h2 id="featured" className="text-2xl font-semibold">
              Featured
            </h2>
            <p className="text-sm text-muted-foreground">A few favourites from every corner of the store.</p>
          </div>
          {categories.ok ? <CategoryNav categories={categories.data} label="Shop by category" /> : null}
        </div>
        <ProductGrid
          products={featured}
          emptyTitle="The catalog is empty"
          emptyDescription="There's nothing for sale yet. Check back soon."
        />
      </section>
      {categoryList.length ? (
        <section aria-labelledby="categories" className="flex flex-col gap-5">
          <h2 id="categories" className="text-2xl font-semibold">
            Categories
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categoryList.map((category) => (
              <li key={category.id}>
                <Link
                  href={categoryPath(category.slug)}
                  prefetch
                  className="group flex items-center justify-between rounded-xl border p-5 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="flex flex-col">
                    <span className="font-semibold">{category.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {category.product_count} {category.product_count === 1 ? "product" : "products"}
                    </span>
                  </span>
                  <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function HomeCatalogSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the catalog">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <ProductGridSkeleton />
    </div>
  );
}
