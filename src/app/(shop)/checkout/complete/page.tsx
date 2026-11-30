import type { Metadata } from "next";
import { Suspense } from "react";

import { CheckoutComplete } from "@/components/shop/checkout-complete";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };

export default function CheckoutCompletePage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Your order" />
      <Suspense fallback={<Skeleton className="h-56 rounded-xl" aria-label="Loading your order" />}>
        <CompleteGate />
      </Suspense>
    </div>
  );
}

async function CompleteGate() {
  // The order belongs to a user: signed out, go to /login?next=/checkout/complete?order=...
  await requireUser();
  return <CheckoutComplete />;
}
