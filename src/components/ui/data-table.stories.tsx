import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";

import { Badge } from "./badge";
import { SortableTableHead, TableLoadMore, TableMessageRow, TableSkeletonRows, type SortState } from "./data-table";
import { EmptyState } from "./empty-state";
import { Money } from "./money";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const meta = { title: "UI/Data table", component: Table } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

type Column = "created_at" | "total";
const rows = Array.from({ length: 8 }, (_, i) => ({
  number: `SF-${1001 + i}`,
  email: `customer${i + 1}@example.com`,
  status: i % 4 === 3 ? "refunded" : "paid",
  total: 1900 + i * 1150,
  day: 29 - i,
}));

function OrdersTable({ loading = false, empty = false }: { loading?: boolean; empty?: boolean }) {
  const [sort, setSort] = useState<SortState<Column>>({ column: "created_at", direction: "desc" });
  const [count, setCount] = useState(5);
  const sorted = [...rows].sort((a, b) => {
    const d = sort.column === "total" ? a.total - b.total : a.day - b.day;
    return sort.direction === "asc" ? d : -d;
  });
  const visible = empty ? [] : sorted.slice(0, count);
  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Status</TableHead>
            <SortableTableHead column="created_at" sort={sort} onSortChange={setSort}>Date</SortableTableHead>
            <SortableTableHead column="total" sort={sort} onSortChange={setSort} align="right">Total</SortableTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableSkeletonRows columns={5} />
          ) : visible.length === 0 ? (
            <TableMessageRow columns={5}>
              <EmptyState className="border-0" title="No orders match" description="Try a different search or status." />
            </TableMessageRow>
          ) : (
            visible.map((r) => (
              <TableRow key={r.number}>
                <TableCell className="font-medium">{r.number}</TableCell>
                <TableCell>{r.email}</TableCell>
                <TableCell><Badge variant={r.status === "paid" ? "success" : "outline"}>{r.status}</Badge></TableCell>
                <TableCell>Nov {r.day}, 2026</TableCell>
                <TableCell className="text-right"><Money cents={r.total} currency="USD" /></TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {!loading && !empty ? (
        <TableLoadMore count={visible.length} hasNextPage={count < rows.length} isFetchingNextPage={false} onLoadMore={() => setCount((c) => c + 3)} noun="orders" />
      ) : null}
    </div>
  );
}

/** Sortable headers map onto the API's sort + direction params; "Load more" follows next_cursor. */
export const SortableWithLoadMore: Story = { render: () => <OrdersTable /> };
export const Loading: Story = { render: () => <OrdersTable loading /> };
export const Empty: Story = { render: () => <OrdersTable empty /> };
