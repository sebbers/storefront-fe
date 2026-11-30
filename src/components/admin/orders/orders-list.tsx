"use client";

import { ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { SortableTableHead, type SortState } from "@/components/ui/data-table";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { dayRangeToInstants } from "@/lib/admin/date-range";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

type Order = Schema<"AdminOrderSummary">;
export const ORDER_STATUSES = ["pending", "paid", "failed", "canceled", "partially_refunded", "refunded"] as const;
const ORDER_KINDS = ["checkout", "renewal", "redemption", "invoice"] as const;
type SortColumn = "created_at" | "total" | "relevance";

/**
 * The sort actually sent: "relevance" only means something with a search, so without one it
 * falls back to newest first.
 */
export function effectiveOrderSort(sort: SortState<SortColumn>, q: string): SortState<SortColumn> {
  if (sort.column === "relevance" && !q) return { column: "created_at", direction: "desc" };
  return sort;
}

/**
 * The admin order list. With `customerId` it lists only that customer's orders (the customer
 * detail page's "all orders" view); pass `header` to replace the default page header.
 */
export function OrdersList({ customerId, header }: { customerId?: number; header?: React.ReactNode }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof ORDER_STATUSES)[number] | "">("");
  const [kind, setKind] = useState<(typeof ORDER_KINDS)[number] | "">("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [sortState, setSort] = useState<SortState<SortColumn>>({ column: "created_at", direction: "desc" });
  const q = useDebouncedValue(search.trim());
  const sort = effectiveOrderSort(sortState, q);
  const range = dayRangeToInstants({ from: fromDay, to: toDay });
  const badRange = !!(fromDay && toDay && fromDay > toDay);
  const filters = { q, status, kind, range, sort, customerId };

  const { query, rows } = useAdminList(adminKeys.orders.list(filters), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/orders", {
        params: {
          query: {
            q: orUndefined(q),
            status: orUndefined(status),
            kind: orUndefined(kind),
            customer_id: customerId,
            from: range.from,
            to: badRange ? undefined : range.to,
            sort: sort.column,
            direction: sort.direction,
            after,
            limit: ADMIN_PAGE_SIZE,
          },
        },
      }),
    ),
  );
  const filtered = !!(q || status || kind || fromDay || toDay);

  return (
    <>
      {header ?? <PageHeader title="Orders" description="Search by order number, customer email or name." />}
      <FilterBar>
        <FilterField label="Search" htmlFor="order-search" className="w-full sm:w-72">
          <Input
            id="order-search"
            type="search"
            placeholder="SF-10042, alice@example.com, Alice"
            value={search}
            onChange={(e) => {
              const next = e.target.value;
              setSearch(next);
              // Searching sorts by relevance; clearing the search goes back to newest first.
              if (next.trim() && !search.trim()) setSort({ column: "relevance", direction: "desc" });
            }}
            autoComplete="off"
          />
        </FilterField>
        <FilterField label="Status" htmlFor="order-status">
          <NativeSelect
            id="order-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            placeholder="All statuses"
            options={enumOptions(ORDER_STATUSES)}
          />
        </FilterField>
        <FilterField label="Kind" htmlFor="order-kind">
          <NativeSelect
            id="order-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            placeholder="All kinds"
            options={enumOptions(ORDER_KINDS)}
          />
        </FilterField>
        <FilterField label="Created from" htmlFor="order-from">
          <Input id="order-from" type="date" value={fromDay} onChange={(e) => setFromDay(e.target.value)} className="w-40" />
        </FilterField>
        <FilterField label="Created to" htmlFor="order-to">
          <Input
            id="order-to"
            type="date"
            value={toDay}
            onChange={(e) => setToDay(e.target.value)}
            className="w-40"
            aria-invalid={badRange || undefined}
            aria-describedby={badRange ? "order-range-error" : undefined}
          />
        </FilterField>
        {q ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={sort.column === "relevance"}
            onClick={() => setSort(sort.column === "relevance" ? { column: "created_at", direction: "desc" } : { column: "relevance", direction: "desc" })}
          >
            {sort.column === "relevance" ? "Sorted by best match" : "Sort by best match"}
          </Button>
        ) : null}
        {badRange ? (
          <p id="order-range-error" role="alert" className="basis-full text-sm text-destructive">
            The end date must be on or after the start date.
          </p>
        ) : null}
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={6}
        noun="orders"
        caption="Orders"
        head={
          <>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Kind</TableHead>
            <SortableTableHead column="created_at" sort={sort} onSortChange={setSort}>
              Created
            </SortableTableHead>
            <SortableTableHead column="total" sort={sort} onSortChange={setSort} align="right">
              Total
            </SortableTableHead>
          </>
        }
        empty={
          filtered ? (
            <EmptyState title="No orders match" description="Try another search or clear the filters." />
          ) : (
            <EmptyState
              icon={<ReceiptIcon aria-hidden />}
              title="No orders yet"
              description={customerId ? "This customer hasn't placed any orders." : "Orders appear here once customers check out."}
            />
          )
        }
      >
        {rows.map((o) => (
          <OrderRow key={o.id} order={o} />
        ))}
      </AdminTable>
    </>
  );
}

function OrderRow({ order }: { order: Order }) {
  return (
    <TableRow>
      <TableCell>
        <Link href={`/admin/orders/${order.id}`} className="font-mono font-medium hover:underline">
          {order.number}
        </Link>
        <p className="text-xs text-muted-foreground">
          {order.item_count} {order.item_count === 1 ? "item" : "items"}
        </p>
      </TableCell>
      <TableCell className="max-w-64">
        <Link href={`/admin/customers/${order.customer.id}`} className="block truncate hover:underline">
          {order.customer.name || order.customer.email}
        </Link>
        {order.customer.name ? <p className="truncate text-xs text-muted-foreground">{order.customer.email}</p> : null}
      </TableCell>
      <TableCell>
        <StatusBadge status={order.status} />
      </TableCell>
      <TableCell className="capitalize">{order.kind}</TableCell>
      <TableCell>
        <DateTime value={order.created_at} format="datetime" />
      </TableCell>
      <TableCell className="text-right">
        <Money cents={order.total_cents} currency={order.currency} />
      </TableCell>
    </TableRow>
  );
}
