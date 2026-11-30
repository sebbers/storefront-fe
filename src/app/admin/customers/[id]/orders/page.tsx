import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { CustomerOrders } from "@/components/admin/customers/customer-orders";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Customer orders" };

async function List({ params }: { params: PageProps<"/admin/customers/[id]/orders">["params"] }) {
  const { id } = await params;
  return <CustomerOrders customerId={parseIdParam(id)} />;
}

export default function AdminCustomerOrdersPage({ params }: PageProps<"/admin/customers/[id]/orders">) {
  return (
    <AdminPage>
      <List params={params} />
    </AdminPage>
  );
}
