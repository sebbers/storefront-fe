"use client";

import { useQuery } from "@tanstack/react-query";

import { BackLink } from "@/components/admin/back-link";
import { OrdersList } from "@/components/admin/orders/orders-list";
import { PageHeader } from "@/components/ui/page-header";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

/**
 * Every order of one customer, with the same search, filters, sort and "Load more" as
 * /admin/orders. The customer's name comes from the (usually cached) detail query; the list
 * doesn't wait for it.
 */
export function CustomerOrders({ customerId }: { customerId: number }) {
  const customer = useQuery({
    queryKey: adminKeys.customers.detail(customerId),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/customers/{customer_id}", { params: { path: { customer_id: customerId } } })),
  });
  const who = customer.data ? customer.data.name || customer.data.email : null;
  return (
    <OrdersList
      customerId={customerId}
      header={
        <PageHeader
          eyebrow={<BackLink href={`/admin/customers/${customerId}`}>{who ?? "Customer"}</BackLink>}
          title={who ? `Orders of ${who}` : "Orders"}
          description="Every order this customer has placed. Search by order number."
        />
      }
    />
  );
}
