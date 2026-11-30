import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { InvoicesList } from "@/components/admin/meters/invoices";

export const metadata: Metadata = { title: "Invoices" };

export default function AdminInvoicesPage() {
  return (
    <AdminPage>
      <InvoicesList />
    </AdminPage>
  );
}
