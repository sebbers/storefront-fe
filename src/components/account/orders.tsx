"use client";

import { PackageIcon } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { TableLoadMore, TableMessageRow, TableSkeletonRows } from "@/components/ui/data-table";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrders, type OrderSummary } from "@/lib/account/hooks";
import { flattenPages } from "@/lib/api";
import { buttonVariants } from "@/components/ui/button";

import { OrderStatusBadge } from "./status-badges";

const COLUMNS = 5;

export function OrdersPage() {
  const orders = useOrders();
  const rows = flattenPages(orders.data?.pages);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Orders" description="Everything you've bought, renewed or redeemed, with receipts and license keys." />
      {orders.isSuccess && rows.length === 0 ? (
        <EmptyState
          icon={<PackageIcon aria-hidden />}
          title="No orders yet"
          description="When you buy something, the receipt and any license keys are kept here."
          action={
            <Link href="/" className={buttonVariants()}>
              Browse products
            </Link>
          }
        />
      ) : (
        <Card className="py-0">
          <OrdersTable
            orders={rows}
            loading={orders.isPending}
            error={orders.isError ? (
              <ErrorState error={orders.error} onRetry={() => orders.refetch()} isRetrying={orders.isFetching} className="m-4" />
            ) : null}
          />
          {orders.isSuccess ? (
            <TableLoadMore
              count={rows.length}
              hasNextPage={orders.hasNextPage}
              isFetchingNextPage={orders.isFetchingNextPage}
              onLoadMore={() => orders.fetchNextPage()}
              noun={rows.length === 1 ? "order" : "orders"}
            />
          ) : null}
        </Card>
      )}
    </div>
  );
}

/** Orders table, also used (without paging) on the overview. */
export function OrdersTable({
  orders,
  loading = false,
  error = null,
  skeletonRows = 5,
}: {
  orders: OrderSummary[];
  loading?: boolean;
  error?: React.ReactNode;
  skeletonRows?: number;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Date</TableHead>
          <TableHead className="hidden sm:table-cell">Items</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          <TableSkeletonRows rows={skeletonRows} columns={COLUMNS} />
        ) : error ? (
          <TableMessageRow columns={COLUMNS}>{error}</TableMessageRow>
        ) : (
          orders.map((order) => (
            <TableRow key={order.number}>
              <TableCell>
                <Link href={`/account/orders/${encodeURIComponent(order.number)}`} className="font-mono font-medium underline-offset-4 hover:underline">
                  {order.number}
                </Link>
              </TableCell>
              <TableCell>
                <DateTime value={order.created_at} />
              </TableCell>
              <TableCell className="hidden sm:table-cell">{order.item_count}</TableCell>
              <TableCell>
                <OrderStatusBadge status={order.status} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <Money cents={order.total_cents} currency={order.currency} />
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
