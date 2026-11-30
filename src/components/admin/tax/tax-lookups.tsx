"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { StatusBadge } from "@/components/admin/status-badge";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { bpsToPercent } from "@/lib/admin/money-input";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

const SOURCE_LABELS = { service: "Rate service", postal_fallback: "Postal fallback", table: "Rates table" } as const;

export function TaxLookups() {
  const queryClient = useQueryClient();
  const [jurisdiction, setJurisdiction] = useState("");
  const j = useDebouncedValue(jurisdiction.trim());
  const { query, rows } = useAdminList(adminKeys.tax.lookups({ j }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/tax/lookups", { params: { query: { jurisdiction: orUndefined(j), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Cached address → jurisdiction answers from the external rate service. Forget one to make the next quote for that
        address ask again.
      </p>
      <FilterBar className="mb-0">
        <FilterField label="Jurisdiction" htmlFor="lookup-jurisdiction">
          <Input id="lookup-jurisdiction" type="search" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} autoComplete="off" />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={6}
        noun="lookups"
        caption="Tax lookup cache"
        head={
          <>
            <TableHead>Address hash</TableHead>
            <TableHead>Jurisdiction</TableHead>
            <TableHead className="text-right">Rate</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Fetched / expires</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={<EmptyState title={j ? "No lookups match" : "The cache is empty"} description="Lookups appear after checkout quotes." />}
      >
        {rows.map((l) => (
          <TableRow key={l.id}>
            <TableCell>
              <code className="font-mono text-xs" title={l.address_hash}>
                {l.address_hash.slice(0, 12)}…
              </code>
            </TableCell>
            <TableCell>{l.jurisdiction}</TableCell>
            <TableCell className="text-right tabular-nums">{bpsToPercent(l.rate_bps)}%</TableCell>
            <TableCell>{SOURCE_LABELS[l.source]}</TableCell>
            <TableCell className="text-sm">
              <DateTime value={l.fetched_at} format="datetime" />
              <span className="block text-xs text-muted-foreground">
                {l.expired ? <StatusBadge status="expired" /> : <>expires <DateTime value={l.expires_at} /></>}
              </span>
            </TableCell>
            <TableCell className="text-right">
              <ConfirmAction
                trigger="Forget"
                triggerVariant="ghost"
                triggerLabel={`Forget lookup ${l.address_hash.slice(0, 12)}`}
                title="Forget this cached lookup?"
                description="The next quote for this address asks the rate service again."
                confirmLabel="Forget lookup"
                destructive
                onConfirm={async () => {
                  unwrap(await api.DELETE("/api/v1/admin/tax/lookups/{lookup_id}", { params: { path: { lookup_id: l.id } } }));
                  await queryClient.invalidateQueries({ queryKey: adminKeys.tax.all });
                  toast.success("Lookup forgotten");
                }}
              />
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
    </div>
  );
}
