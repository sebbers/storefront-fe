"use client";

import Link from "next/link";

import { AdminTable } from "@/components/admin/admin-table";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

export function DiscountRedemptions({ discountId }: { discountId: number }) {
  const { query, rows } = useAdminList(adminKeys.discounts.redemptions(discountId), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/discounts/{discount_id}/redemptions", {
        params: { path: { discount_id: discountId }, query: { after, limit: ADMIN_PAGE_SIZE } },
      }),
    ),
  );
  return (
    <AdminTable
      query={query}
      count={rows.length}
      columns={3}
      noun="redemptions"
      caption="Redemptions"
      head={
        <>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Date</TableHead>
        </>
      }
      empty={<EmptyState title="Not redeemed yet" />}
    >
      {rows.map((r) => (
        <TableRow key={r.id}>
          <TableCell>
            <Link href={`/admin/orders/${r.order_id}`} className="font-mono hover:underline">
              {r.order_number}
            </Link>
          </TableCell>
          <TableCell>
            <Link href={`/admin/customers/${r.user_id}`} className="hover:underline">
              {r.user_email}
            </Link>
          </TableCell>
          <TableCell>
            <DateTime value={r.created_at} />
          </TableCell>
        </TableRow>
      ))}
    </AdminTable>
  );
}
