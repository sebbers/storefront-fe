import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { WebhooksList } from "@/components/admin/ops/webhooks";

export const metadata: Metadata = { title: "Webhooks" };

export default function AdminWebhooksListPage() {
  return (
    <AdminPage>
      <WebhooksList />
    </AdminPage>
  );
}
