import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutSkeleton, CheckoutView } from "@/components/shop/checkout-view";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/** Checkout needs an account (orders, keys and subscriptions belong to a user). */
export default function CheckoutPage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Checkout" />
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutGate />
      </Suspense>
    </div>
  );
}

async function CheckoutGate() {
  // Signed out (or an expired session): /login?next=/checkout (query kept). The guest cart merges on login.
  await requireUser();
  return <CheckoutView />;
}
