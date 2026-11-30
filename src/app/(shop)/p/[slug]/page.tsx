import { DownloadIcon, KeyRoundIcon, RepeatIcon, ZapIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductPurchase } from "@/components/shop/add-to-cart";
import { CatalogError } from "@/components/shop/catalog-states";
import { ProductDescription } from "@/components/shop/markdown";
import { ProductGallery } from "@/components/shop/product-gallery";
import { TrackEvent } from "@/components/shop/track-event";
import { Skeleton } from "@/components/ui/skeleton";
import { getProduct, staticSlugs } from "@/lib/shop/catalog";
import { hasRecurringPrice } from "@/lib/shop/pricing";
import { categoryPath, jsonLdString, plainTextSummary, productJsonLd, productPath } from "@/lib/shop/seo";
import type { ProductDetail } from "@/lib/shop/types";

/** Prerender every active product at build time; new ones render on first visit, then cache. */
export function generateStaticParams() {
  return staticSlugs("products");
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product.ok) return { title: product.notFound ? "Product not found" : "Product", robots: { index: false } };
  const { name, description, images } = product.data;
  const summary = plainTextSummary(description);
  const image = [...images].sort((a, b) => a.position - b.position)[0];
  return {
    title: name,
    description: summary,
    alternates: { canonical: productPath(slug) },
    openGraph: {
      title: name,
      description: summary,
      url: productPath(slug),
      type: "website",
      ...(image ? { images: [{ url: image.url, alt: image.alt || name }] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: name, description: summary },
  };
}

export default function ProductPage({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/p/[slug]">, "params">) {
  const { slug } = await params;
  const result = await getProduct(slug);
  if (!result.ok && result.notFound) notFound();
  if (!result.ok) return <CatalogError message={result.message} title="This product didn't load" />;
  const product = result.data;
  return (
    <article className="flex flex-col gap-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(productJsonLd(product)) }} />
      <TrackEvent
        name="product_view"
        dedupeKey={product.slug}
        properties={{ product_id: product.id, product_slug: product.slug, category: product.category?.slug ?? null }}
      />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <ProductGallery images={product.images} productName={product.name} />
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href="/" className="hover:text-foreground hover:underline">
                    Shop
                  </Link>
                </li>
                {product.category ? (
                  <>
                    <li aria-hidden>/</li>
                    <li>
                      <Link href={categoryPath(product.category.slug)} className="hover:text-foreground hover:underline">
                        {product.category.name}
                      </Link>
                    </li>
                  </>
                ) : null}
              </ol>
            </nav>
            <h1 className="text-3xl font-semibold sm:text-4xl">{product.name}</h1>
          </div>
          <ProductPurchase productName={product.name} prices={product.prices} />
          <Deliverables product={product} />
        </div>
      </div>
      {product.description.trim() ? (
        <section aria-labelledby="about" className="flex max-w-3xl flex-col gap-4">
          <h2 id="about" className="text-xl font-semibold">
            About {product.name}
          </h2>
          <ProductDescription markdown={product.description} />
        </section>
      ) : null}
    </article>
  );
}

function Deliverables({ product }: { product: ProductDetail }) {
  const items: { icon: React.ReactNode; text: string }[] = [
    { icon: <ZapIcon aria-hidden />, text: "Delivered instantly after payment" },
  ];
  if (product.delivers_license_key) items.push({ icon: <KeyRoundIcon aria-hidden />, text: "License key on your receipt and in your account" });
  if (product.has_download) items.push({ icon: <DownloadIcon aria-hidden />, text: "Download link included" });
  if (hasRecurringPrice(product.prices)) items.push({ icon: <RepeatIcon aria-hidden />, text: "Subscriptions can be canceled any time from your account" });
  return (
    <ul className="flex flex-col gap-2 rounded-xl bg-muted/50 p-4 text-sm">
      {items.map((item) => (
        <li key={item.text} className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:text-muted-foreground">
          {item.icon}
          {item.text}
        </li>
      ))}
    </ul>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12" aria-busy="true" aria-label="Loading the product">
      <Skeleton className="aspect-[4/3] rounded-xl" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-11" />
      </div>
    </div>
  );
}
