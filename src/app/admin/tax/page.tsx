import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { TaxAdmin } from "@/components/admin/tax/tax-page";

export const metadata: Metadata = { title: "Tax" };

export default function AdminTaxPage() {
  return (
    <AdminPage>
      <TaxAdmin />
    </AdminPage>
  );
}
