import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { SubscriptionsList } from "@/components/admin/subscriptions/subscriptions-list";

export const metadata: Metadata = { title: "Subscriptions" };

export default function AdminSubscriptionsPage() {
  return (
    <AdminPage>
      <SubscriptionsList />
    </AdminPage>
  );
}
