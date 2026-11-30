import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CatalogError, ProductGridSkeleton } from "@/components/shop/catalog-states";
import { CategoryNav } from "@/components/shop/category-nav";
import { ProductGrid } from "@/components/shop/product-grid";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_NAME } from "@/lib/constants";
import { getCategories, getCategory, getProducts, staticSlugs } from "@/lib/shop/catalog";
import { categoryPath } from "@/lib/shop/seo";

/** Prerender every category the API lists at build time; others render on first visit, then cache. */
export function generateStaticParams() {
  return staticSlugs("categories");
}

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category.ok) return { title: category.notFound ? "Category not found" : "Shop", robots: { index: false } };
  const { name, product_count } = category.data;
  const description = `${name} on ${SITE_NAME}: ${product_count} ${product_count === 1 ? "product" : "products"} with instant delivery.`;
  return {
    title: name,
    description,
    alternates: { canonical: categoryPath(slug) },
    openGraph: { title: name, description, url: categoryPath(slug), type: "website" },
  };
}

export default function CategoryPage({ params }: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<CategorySkeleton />}>
      <CategoryContent params={params} />
    </Suspense>
  );
}

async function CategoryContent({ params }: Pick<PageProps<"/c/[slug]">, "params">) {
  const { slug } = await params;
  // Sequential: a failed read switches to request-time rendering, which must not cut off another
  // cached read in flight. getCategory reuses the cached category list.
  const category = await getCategory(slug);
  if (!category.ok && category.notFound) notFound();
  if (!category.ok) return <CatalogError message={category.message} title="This category didn't load" />;
  const categories = await getCategories();
  const products = await getProducts(slug);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link href="/" className="hover:text-foreground hover:underline">
            Shop
          </Link>
        }
        title={category.data.name}
        description={`${category.data.product_count} ${category.data.product_count === 1 ? "product" : "products"}`}
      />
      {categories.ok ? <CategoryNav categories={categories.data} current={slug} /> : null}
      {products.ok ? (
        <ProductGrid
          products={products.data}
          emptyTitle="Nothing in this category yet"
          emptyDescription="New products are added regularly. Browse the rest of the store in the meantime."
          emptyAction={
            <Link href="/" className={buttonVariants()}>
              Back to the shop
            </Link>
          }
        />
      ) : (
        <CatalogError message={products.message} title="The products didn't load" />
      )}
    </div>
  );
}

function CategorySkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading the category">
      <div className="flex flex-col gap-2 pb-6">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-28 rounded-full" />
        ))}
      </div>
      <ProductGridSkeleton />
    </div>
  );
}
