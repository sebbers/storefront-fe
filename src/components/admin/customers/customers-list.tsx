"use client";

import { UsersIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

export function CustomersList() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"customer" | "admin" | "">("");
  const q = useDebouncedValue(search.trim());
  const { query, rows } = useAdminList(adminKeys.customers.list({ q, role }), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/customers", {
        params: { query: { q: orUndefined(q), role: orUndefined(role), after, limit: ADMIN_PAGE_SIZE } },
      }),
    ),
  );

  return (
    <>
      <PageHeader title="Customers" description="Accounts, what they bought and how to reach them." />
      <FilterBar>
        <FilterField label="Search" htmlFor="customer-search" className="w-full sm:w-72">
          <Input
            id="customer-search"
            type="search"
            placeholder="Email or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off"
          />
        </FilterField>
        <FilterField label="Role" htmlFor="customer-role">
          <NativeSelect
            id="customer-role"
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
            placeholder="All roles"
            options={enumOptions(["customer", "admin"])}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="customers"
        caption="Customers"
        head={
          <>
            <TableHead>Customer</TableHead>
            <TableHead>Role</TableHead>
            <TableHead className="text-right">Orders</TableHead>
            <TableHead className="text-right">Total spent</TableHead>
            <TableHead>Joined</TableHead>
          </>
        }
        empty={
          q || role ? (
            <EmptyState title="No customers match" description="Try another search or clear the filter." />
          ) : (
            <EmptyState icon={<UsersIcon aria-hidden />} title="No customers yet" />
          )
        }
      >
        {rows.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="max-w-72">
              <Link href={`/admin/customers/${c.id}`} className="block truncate font-medium hover:underline">
                {c.name || c.email}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                {c.email}
                {c.email_verified ? "" : " · unverified"}
              </p>
            </TableCell>
            <TableCell>
              {c.role === "admin" ? <StatusBadge status="admin" /> : <span className="text-muted-foreground">Customer</span>}
            </TableCell>
            <TableCell className="text-right tabular-nums">{c.orders_count}</TableCell>
            <TableCell className="text-right">
              <Money cents={c.total_spent_cents} currency={c.currency} />
            </TableCell>
            <TableCell>
              <DateTime value={c.created_at} />
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
    </>
  );
}
