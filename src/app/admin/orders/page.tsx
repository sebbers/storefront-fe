import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { OrdersList } from "@/components/admin/orders/orders-list";

export const metadata: Metadata = { title: "Orders" };

export default function AdminOrdersPage() {
  return (
    <AdminPage>
      <OrdersList />
    </AdminPage>
  );
}
