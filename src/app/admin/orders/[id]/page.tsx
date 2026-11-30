import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { OrderDetail } from "@/components/admin/orders/order-detail";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Order" };

async function Detail({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const { id } = await params;
  return <OrderDetail orderId={parseIdParam(id)} />;
}

export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <AdminPage>
      <Detail params={params} />
    </AdminPage>
  );
}
