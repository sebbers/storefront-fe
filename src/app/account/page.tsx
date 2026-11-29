import { LayoutGridIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Account" };

/** Placeholder: the account track replaces this with active subscriptions and recent orders. */
export default function AccountOverviewPage() {
  return (
    <>
      <PageHeader title="Overview" description="Your subscriptions, recent orders and license keys." />
      <EmptyState
        icon={<LayoutGridIcon aria-hidden />}
        title="Your account overview is on its way"
        description="Active subscriptions and recent orders will show here."
      />
    </>
  );
}
