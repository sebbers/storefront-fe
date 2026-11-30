import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { DiscountsList } from "@/components/admin/discounts/discounts-list";

export const metadata: Metadata = { title: "Discounts" };

export default function AdminDiscountsPage() {
  return (
    <AdminPage>
      <DiscountsList />
    </AdminPage>
  );
}
