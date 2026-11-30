import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { CustomerDetail } from "@/components/admin/customers/customer-detail";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Customer" };

async function Detail({ params }: { params: PageProps<"/admin/customers/[id]">["params"] }) {
  const { id } = await params;
  return <CustomerDetail customerId={parseIdParam(id)} />;
}

export default function AdminCustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  return (
    <AdminPage>
      <Detail params={params} />
    </AdminPage>
  );
}
