import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { InvoiceDetail } from "@/components/admin/meters/invoices";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Invoice" };

async function Detail({ params }: { params: PageProps<"/admin/invoices/[id]">["params"] }) {
  const { id } = await params;
  return <InvoiceDetail invoiceId={parseIdParam(id)} />;
}

export default function AdminInvoicePage({ params }: PageProps<"/admin/invoices/[id]">) {
  return (
    <AdminPage>
      <Detail params={params} />
    </AdminPage>
  );
}
