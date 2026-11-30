"use client";

import { useQueryClient } from "@tanstack/react-query";
import { PercentIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { DiscountForm } from "@/components/admin/discounts/discount-form";
import { DiscountRedemptions } from "@/components/admin/discounts/discount-redemptions";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";

type Discount = Schema<"DiscountOut">;

export function discountValue(d: Discount): string {
  if (d.kind === "percent") return `${d.percent_off}% off`;
  return `${formatMoney(d.amount_off_cents ?? 0, d.currency ?? "USD")} off`;
}

function durationLabel(d: Discount): string {
  if (d.duration === "once") return "Once";
  if (d.duration === "forever") return "Forever";
  return `${d.duration_periods ?? "?"} periods`;
}

type Panel = { mode: "new" } | { mode: "edit"; discount: Discount } | { mode: "redemptions"; discount: Discount } | null;

export function DiscountsList() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<"" | "true" | "false">("");
  const [panel, setPanel] = useState<Panel>(null);
  const q = useDebouncedValue(search.trim());
  const { query, rows } = useAdminList(adminKeys.discounts.list({ q, active }), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/discounts", {
        params: { query: { q: orUndefined(q), active: active === "" ? undefined : active === "true", after, limit: ADMIN_PAGE_SIZE } },
      }),
    ),
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: adminKeys.discounts.all });

  return (
    <>
      <PageHeader
        title="Discounts"
        description="Codes customers enter at checkout."
        actions={
          <Button onClick={() => setPanel({ mode: "new" })}>
            <PlusIcon aria-hidden /> New discount
          </Button>
        }
      />
      <FilterBar>
        <FilterField label="Search" htmlFor="discount-search" className="w-full sm:w-64">
          <Input id="discount-search" type="search" placeholder="Code" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
        </FilterField>
        <FilterField label="Status" htmlFor="discount-active">
          <NativeSelect
            id="discount-active"
            value={active}
            onChange={(e) => setActive(e.target.value as typeof active)}
            placeholder="All"
            options={[
              { value: "true", label: "Active" },
              { value: "false", label: "Inactive" },
            ]}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={6}
        noun="discounts"
        caption="Discounts"
        head={
          <>
            <TableHead>Code</TableHead>
            <TableHead>Value</TableHead>
            <TableHead>Scope</TableHead>
            <TableHead>Redemptions</TableHead>
            <TableHead>Valid</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={
          q || active ? (
            <EmptyState title="No discounts match" />
          ) : (
            <EmptyState icon={<PercentIcon aria-hidden />} title="No discounts yet" description="Create a code to run a promotion." />
          )
        }
      >
        {rows.map((d) => (
          <TableRow key={d.id}>
            <TableCell>
              <span className="font-mono font-medium">{d.code}</span>
              <div className="mt-1">
                <StatusBadge status={d.active ? "active" : "inactive"} />
              </div>
            </TableCell>
            <TableCell>
              {discountValue(d)}
              <p className="text-xs text-muted-foreground">
                {durationLabel(d)}
                {d.min_subtotal_cents ? ` · min ${formatMoney(d.min_subtotal_cents, d.currency ?? "USD")}` : ""}
              </p>
            </TableCell>
            <TableCell>{d.product_ids.length ? `${d.product_ids.length} ${d.product_ids.length === 1 ? "product" : "products"}` : "All products"}</TableCell>
            <TableCell className="tabular-nums">
              {formatCount(d.redemption_count)}
              {d.max_redemptions ? ` / ${formatCount(d.max_redemptions)}` : ""}
              {d.per_customer_limit ? <p className="text-xs text-muted-foreground">{d.per_customer_limit} per customer</p> : null}
            </TableCell>
            <TableCell className="text-sm">
              <DateTime value={d.starts_at} fallback="Now" /> – <DateTime value={d.ends_at} fallback="no end" />
            </TableCell>
            <TableCell className="text-right">
              <div className="flex flex-wrap justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setPanel({ mode: "redemptions", discount: d })}>
                  Redemptions
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPanel({ mode: "edit", discount: d })} aria-label={`Edit ${d.code}`}>
                  Edit
                </Button>
                {d.active ? (
                  <ConfirmAction
                    trigger="Deactivate"
                    triggerVariant="ghost"
                    triggerLabel={`Deactivate ${d.code}`}
                    title={`Deactivate ${d.code}?`}
                    description="Checkout stops accepting the code. Orders that already used it are unchanged."
                    confirmLabel="Deactivate"
                    destructive
                    onConfirm={async () => {
                      unwrap(await api.POST("/api/v1/admin/discounts/{discount_id}/deactivate", { params: { path: { discount_id: d.id } } }));
                      await refresh();
                      toast.success(`${d.code} deactivated`);
                    }}
                  />
                ) : null}
                <ConfirmAction
                  trigger="Delete"
                  triggerVariant="ghost"
                  triggerLabel={`Delete ${d.code}`}
                  title={`Delete ${d.code}?`}
                  description="This can't be undone. A code that has been redeemed can't be deleted: deactivate it instead."
                  confirmLabel="Delete discount"
                  destructive
                  onConfirm={async () => {
                    unwrap(await api.DELETE("/api/v1/admin/discounts/{discount_id}", { params: { path: { discount_id: d.id } } }));
                    await refresh();
                    toast.success(`${d.code} deleted`);
                  }}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
      <Sheet open={panel !== null} onOpenChange={(open) => (open ? null : setPanel(null))}>
        <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>
              {panel?.mode === "new" ? "New discount" : panel?.mode === "edit" ? `Edit ${panel.discount.code}` : panel ? `${panel.discount.code} redemptions` : ""}
            </SheetTitle>
            <SheetDescription>
              {panel?.mode === "redemptions" ? discountValue(panel.discount) : "Money amounts are in USD."}
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {panel?.mode === "new" ? <DiscountForm onDone={() => setPanel(null)} /> : null}
            {panel?.mode === "edit" ? <DiscountForm key={panel.discount.id} discount={panel.discount} onDone={() => setPanel(null)} /> : null}
            {panel?.mode === "redemptions" ? <DiscountRedemptions discountId={panel.discount.id} /> : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
