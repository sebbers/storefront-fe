"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GaugeIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { BillingNav } from "@/components/admin/meters/billing-nav";
import { TierEditor } from "@/components/admin/meters/tier-editor";
import { NativeSelect } from "@/components/admin/native-select";
import { ProductSelect } from "@/components/admin/product-picker";
import { StatusBadge } from "@/components/admin/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { defaultTierRows, tierRangeLabel, tiersToRows, validateTierRows, type TierRow, type TierRowErrors } from "@/lib/admin/tiers";
import { api, type Schema } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";

type Meter = Schema<"MeterOut">;
const AGGREGATIONS = [
  { value: "sum", label: "Sum of quantities (API calls, GB)" },
  { value: "max", label: "Peak quantity (seats, storage)" },
  { value: "count", label: "Number of events" },
];

export function MetersList() {
  const [active, setActive] = useState<"" | "true" | "false">("");
  const [editing, setEditing] = useState<Meter | "new" | null>(null);
  const queryClient = useQueryClient();
  const { query, rows } = useAdminList(adminKeys.meters.list({ active }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/meters", { params: { query: { active: active === "" ? undefined : active === "true", after, limit: ADMIN_PAGE_SIZE } } })),
  );
  return (
    <>
      <PageHeader
        title="Meters & invoices"
        description="Usage meters with graduated tiers, and the monthly usage invoices they produce."
        actions={
          <Button onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden /> New meter
          </Button>
        }
      />
      <BillingNav current="meters" />
      <FilterBar>
        <FilterField label="Status" htmlFor="meter-active">
          <NativeSelect
            id="meter-active"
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
        columns={5}
        noun="meters"
        caption="Meters"
        head={
          <>
            <TableHead>Meter</TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Aggregation</TableHead>
            <TableHead>Tiers</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={<EmptyState icon={<GaugeIcon aria-hidden />} title="No meters yet" description="A meter turns reported usage into invoice lines." />}
      >
        {rows.map((m) => (
          <TableRow key={m.id}>
            <TableCell>
              <span className="font-medium">{m.name}</span> <StatusBadge status={m.active ? "active" : "inactive"} />
              <p className="font-mono text-xs text-muted-foreground">
                {m.key} · {m.unit}
              </p>
            </TableCell>
            <TableCell>
              <Link href={`/admin/products/${m.product_id}`} className="hover:underline">
                {m.product_name}
              </Link>
            </TableCell>
            <TableCell className="capitalize">{m.aggregation}</TableCell>
            <TableCell className="text-xs">
              <ul>
                {m.tiers.map((t, i) => (
                  <li key={i} className="tabular-nums">
                    {tierRangeLabel(i === 0 ? 1 : (m.tiers[i - 1].up_to ?? 0) + 1, t.up_to)}: {t.unit_cents === 0 ? "free" : formatMoney(t.unit_cents, "USD")}
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`}>
                  Edit
                </Button>
                <ConfirmAction
                  trigger="Delete"
                  triggerVariant="ghost"
                  triggerLabel={`Delete ${m.name}`}
                  title={`Delete the ${m.name} meter?`}
                  description="Usage can no longer be reported against it. A meter that has billed usage can't be deleted: set it inactive instead."
                  confirmLabel="Delete meter"
                  destructive
                  onConfirm={async () => {
                    unwrap(await api.DELETE("/api/v1/admin/meters/{meter_id}", { params: { path: { meter_id: m.id } } }));
                    await queryClient.invalidateQueries({ queryKey: adminKeys.meters.all });
                    toast.success("Meter deleted");
                  }}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
      <Sheet open={editing !== null} onOpenChange={(open) => (open ? null : setEditing(null))}>
        <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? "New meter" : editing ? `Edit ${editing.name}` : ""}</SheetTitle>
            <SheetDescription>Usage is reported against the key; tiers price each month&apos;s total.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null ? (
              <MeterForm key={editing === "new" ? "new" : editing.id} meter={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function MeterForm({ meter, onDone }: { meter?: Meter; onDone: () => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [productId, setProductId] = useState<number | null>(meter?.product_id ?? null);
  const [key, setKey] = useState(meter?.key ?? "");
  const [name, setName] = useState(meter?.name ?? "");
  const [unit, setUnit] = useState(meter?.unit ?? "");
  const [aggregation, setAggregation] = useState<"sum" | "max" | "count">(meter?.aggregation ?? "sum");
  const [active, setActive] = useState(meter?.active ?? true);
  const [rows, setRows] = useState<TierRow[]>(() => (meter ? tiersToRows(meter.tiers) : defaultTierRows()));
  const [submitted, setSubmitted] = useState(false);

  const tiers = validateTierRows(rows);
  const fieldErrors = {
    product: productId === null ? "Choose a product" : null,
    key: /^[a-z0-9_.]{1,100}$/.test(key) ? null : "Lowercase letters, numbers, dots and underscores (up to 100)",
    name: name.trim() ? null : "Enter a name",
    unit: unit.trim() ? null : "Enter a unit, e.g. API calls",
  };
  const valid = tiers.ok && Object.values(fieldErrors).every((e) => !e);

  const save = useMutation({
    mutationFn: async () => {
      if (!tiers.ok) throw new Error("invalid tiers");
      const body = { product_id: productId!, key, name: name.trim(), unit: unit.trim(), aggregation, active, tiers: tiers.tiers };
      return meter
        ? unwrap(await api.PATCH("/api/v1/admin/meters/{meter_id}", { params: { path: { meter_id: meter.id } }, body }))
        : unwrap(await api.POST("/api/v1/admin/meters", { body }));
    },
    onSuccess: (m) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.meters.all });
      toast.success(meter ? `Saved ${m.name}` : `Created ${m.name}`);
      onDone();
    },
  });
  const apiError = save.error ? asApiError(save.error) : null;
  const apiField = (f: string) => (apiError?.field === f ? apiError.message : null);
  const shown = (e: string | null) => (submitted ? e : null);
  const rowErrors: TierRowErrors[] = submitted && !tiers.ok ? tiers.rowErrors : [];

  const field = (f: "key" | "name" | "unit", label: string, value: string, set: (v: string) => void, extra?: React.ComponentProps<typeof Input>) => {
    const err = shown(fieldErrors[f]) ?? apiField(f);
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-${f}`}>{label}</Label>
        <Input
          id={`${id}-${f}`}
          value={value}
          onChange={(e) => set(e.target.value)}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-${f}-err` : undefined}
          autoComplete="off"
          {...extra}
        />
        {err ? (
          <p id={`${id}-${f}-err`} className="text-sm text-destructive">
            {err}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
        if (valid) save.mutate();
      }}
    >
      {apiError && !["key", "name", "unit", "tiers", "product_id"].includes(apiError.field ?? "") ? (
        <Alert variant="destructive">
          <AlertDescription className="text-destructive">{apiError.message}</AlertDescription>
        </Alert>
      ) : null}
      <ProductSelect
        value={productId}
        onChange={setProductId}
        error={shown(fieldErrors.product) ?? apiField("product_id")}
        description="A product that delivers nothing on payment (no license key or download)."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {field("name", "Name", name, setName, { placeholder: "API calls" })}
        {field("key", "Key", key, setKey, { placeholder: "api.calls", className: "font-mono" })}
        {field("unit", "Unit", unit, setUnit, { placeholder: "calls" })}
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-agg`}>Aggregation</Label>
          <NativeSelect id={`${id}-agg`} value={aggregation} onChange={(e) => setAggregation(e.target.value as typeof aggregation)} options={AGGREGATIONS} className="w-full" />
        </div>
      </div>
      <TierEditor
        rows={rows}
        onChange={setRows}
        rowErrors={rowErrors}
        formError={(submitted && !tiers.ok ? tiers.formError : null) ?? apiField("tiers")}
        unit={unit.trim() || "units"}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Active (accepts usage)
      </label>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : meter ? "Save meter" : "Create meter"}
      </Button>
    </form>
  );
}
