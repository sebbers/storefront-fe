import { ActivityIcon, CreditCardIcon, RepeatIcon, TrendingDownIcon } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { requireAdmin } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Dashboard" };

/** Placeholder: the admin track replaces this with GET /admin/metrics. */
export default async function AdminDashboardPage() {
  // Every protected page checks the session itself; the layout alone misses client navigation.
  await requireAdmin();
  return (
    <>
      <PageHeader title="Dashboard" description="Revenue, MRR, subscriptions, churn and top products." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net revenue" value={null} icon={<CreditCardIcon />} loading />
        <StatCard label="MRR" value={null} icon={<ActivityIcon />} loading />
        <StatCard label="Active subscriptions" value={null} icon={<RepeatIcon />} loading />
        <StatCard label="Churn" value={null} icon={<TrendingDownIcon />} loading />
      </div>
    </>
  );
}
