"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";

import { BackLink } from "@/components/admin/back-link";
import { DetailPageSkeleton } from "@/components/admin/detail-skeleton";
import { LicenseKeyPool } from "@/components/admin/products/license-key-pool";
import { ProductDetailsForm } from "@/components/admin/products/product-details-form";
import { ProductImages } from "@/components/admin/products/product-images";
import { ProductPrices } from "@/components/admin/products/product-prices";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

export function ProductEditor({ productId }: { productId: number }) {
  const product = useQuery({
    queryKey: adminKeys.products.detail(productId),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/products/{product_id}", { params: { path: { product_id: productId } } })),
  });

  if (product.isPending) return <DetailPageSkeleton />;
  if (product.isError) {
    return (
      <>
        <PageHeader eyebrow={<BackLink href="/admin/products">Products</BackLink>} title="Product" />
        <ErrorState
          error={product.error}
          title={(product.error as { isNotFound?: boolean }).isNotFound ? "Product not found" : undefined}
          onRetry={() => product.refetch()}
          isRetrying={product.isFetching}
        />
      </>
    );
  }
  const p = product.data;
  return (
    <>
      <PageHeader
        eyebrow={<BackLink href="/admin/products">Products</BackLink>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {p.name} <StatusBadge status={p.status} />
          </span>
        }
        description={p.category ? `In ${p.category.name}` : "No category"}
        actions={
          p.status === "active" ? (
            <Link href={`/p/${p.slug}`} target="_blank" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ExternalLinkIcon aria-hidden /> View in store
            </Link>
          ) : null
        }
      />
      <div className="flex flex-col gap-6">
        {/* key: a saved product re-seeds the form with what the API stored. */}
        <ProductDetailsForm key={p.updated_at} product={p} />
        <ProductPrices product={p} />
        <div className="grid gap-6 xl:grid-cols-2">
          <ProductImages product={p} />
          <LicenseKeyPool product={p} />
        </div>
      </div>
    </>
  );
}
