import type { Metadata } from "next";
import { Suspense } from "react";

import { CatalogError } from "@/components/shop/catalog-states";
import { PricingSkeleton, PricingView } from "@/components/shop/pricing-view";
import { PageHeader } from "@/components/ui/page-header";
import { SITE_NAME } from "@/lib/constants";
import { getProducts } from "@/lib/shop/catalog";
import { subscriptionProducts } from "@/lib/shop/featured";

const description = `Subscription plans on ${SITE_NAME}: monthly or yearly, many with a free trial. Cancel any time.`;

export const metadata: Metadata = {
  title: "Pricing",
  description,
  alternates: { canonical: "/pricing" },
  openGraph: { title: `Pricing · ${SITE_NAME}`, description, url: "/pricing" },
};

/**
 * The plans come from the cached catalog (server); which interval leads is decided in the
 * browser by the visitor's "pricing_page" experiment assignment.
 */
export default function PricingPage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        className="items-center text-center sm:flex-col sm:items-center"
        title="Plans and pricing"
        description="Pay monthly, or yearly and save. Free trials on many plans, and you can cancel any time from your account."
      />
      <Suspense fallback={<PricingSkeleton />}>
        <Plans />
      </Suspense>
    </div>
  );
}

async function Plans() {
  const products = await getProducts();
  if (!products.ok) return <CatalogError message={products.message} title="The plans didn't load" />;
  return <PricingView products={subscriptionProducts(products.data)} />;
}
