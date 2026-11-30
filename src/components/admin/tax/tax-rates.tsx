"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import * as z from "zod";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { bpsToPercent, percentToBps } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { ApiError, unwrap } from "@/lib/errors";

type TaxRate = Schema<"TaxRateOut">;

export const TAX_OVERLAP_CODE = "tax_rate_overlap";

const schema = z
  .object({
    country: z.string().trim().length(2, "Two-letter country code").toUpperCase(),
    region: z.string().trim().min(1, "Enter a region (state)").max(100),
    jurisdiction: z.string().trim().min(1, "Enter a jurisdiction name").max(200),
    postal_code: z.string().trim().max(20),
    rate: z
      .string()
      .trim()
      .refine((v) => {
        const bps = percentToBps(v);
        return bps !== null && bps <= 3000;
      }, "Enter a percent from 0 to 30, with up to 2 decimals"),
    effective_from: z.string().min(1, "Enter the first day it applies"),
    effective_to: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.effective_to && v.effective_from && v.effective_to <= v.effective_from) {
      ctx.addIssue({ code: "custom", path: ["effective_to"], message: "Must be after the start date" });
    }
  });

function defaults(r?: TaxRate): z.input<typeof schema> {
  return {
    country: r?.country ?? "US",
    region: r?.region ?? "",
    jurisdiction: r?.jurisdiction ?? "",
    postal_code: r?.postal_code ?? "",
    rate: r ? bpsToPercent(r.rate_bps) : "",
    effective_from: r?.effective_from ?? "",
    effective_to: r?.effective_to ?? "",
  };
}

/** "Jan 1, 2026 – Dec 31, 2026" style text, remembering effective_to is exclusive. */
export function EffectiveRange({ rate }: { rate: Pick<TaxRate, "effective_from" | "effective_to"> }) {
  return (
    <span className="text-sm">
      <DateTime value={rate.effective_from} fallback="Always" />
      {" → "}
      {rate.effective_to ? (
        <>
          before <DateTime value={rate.effective_to} />
        </>
      ) : (
        "open-ended"
      )}
    </span>
  );
}

export function TaxRates() {
  const queryClient = useQueryClient();
  const [jurisdiction, setJurisdiction] = useState("");
  const [region, setRegion] = useState("");
  const [activeOn, setActiveOn] = useState("");
  const [editing, setEditing] = useState<TaxRate | "new" | null>(null);
  const j = useDebouncedValue(jurisdiction.trim());
  const r = useDebouncedValue(region.trim());
  const { query, rows } = useAdminList(adminKeys.tax.rates({ j, r, activeOn }), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/tax/rates", {
        params: { query: { jurisdiction: orUndefined(j), region: orUndefined(r), active_on: orUndefined(activeOn), after, limit: ADMIN_PAGE_SIZE } },
      }),
    ),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterBar className="mb-0">
          <FilterField label="Jurisdiction" htmlFor="tax-jurisdiction">
            <Input id="tax-jurisdiction" type="search" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} autoComplete="off" />
          </FilterField>
          <FilterField label="Region" htmlFor="tax-region">
            <Input id="tax-region" type="search" value={region} onChange={(e) => setRegion(e.target.value)} className="w-28" autoComplete="off" placeholder="CA" />
          </FilterField>
          <FilterField label="In effect on" htmlFor="tax-active-on">
            <Input id="tax-active-on" type="date" value={activeOn} onChange={(e) => setActiveOn(e.target.value)} className="w-40" />
          </FilterField>
        </FilterBar>
        <Button onClick={() => setEditing("new")}>
          <PlusIcon aria-hidden /> New rate
        </Button>
      </div>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="rates"
        caption="Tax rates"
        head={
          <>
            <TableHead>Jurisdiction</TableHead>
            <TableHead>Location</TableHead>
            <TableHead className="text-right">Rate</TableHead>
            <TableHead>Effective</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={<EmptyState title={j || r || activeOn ? "No rates match" : "No tax rates yet"} description="Orders use the rate in effect on the day they're placed." />}
      >
        {rows.map((rate) => (
          <TableRow key={rate.id}>
            <TableCell className="font-medium">{rate.jurisdiction}</TableCell>
            <TableCell>
              {rate.region}, {rate.country}
              {rate.postal_code ? <span className="text-muted-foreground"> · {rate.postal_code}</span> : null}
            </TableCell>
            <TableCell className="text-right tabular-nums">{bpsToPercent(rate.rate_bps)}%</TableCell>
            <TableCell>
              <EffectiveRange rate={rate} />
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(rate)} aria-label={`Edit ${rate.jurisdiction}`}>
                  Edit
                </Button>
                <ConfirmAction
                  trigger="Delete"
                  triggerVariant="ghost"
                  triggerLabel={`Delete ${rate.jurisdiction}`}
                  title={`Delete the ${rate.jurisdiction} rate?`}
                  description="New quotes stop using it. Past orders keep the tax they were charged. To end a rate on a date instead, edit its end date."
                  confirmLabel="Delete rate"
                  destructive
                  onConfirm={async () => {
                    unwrap(await api.DELETE("/api/v1/admin/tax/rates/{rate_id}", { params: { path: { rate_id: rate.id } } }));
                    await queryClient.invalidateQueries({ queryKey: adminKeys.tax.all });
                    toast.success("Rate deleted");
                  }}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
      <Dialog open={editing !== null} onOpenChange={(open) => (open ? null : setEditing(null))}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New tax rate" : editing ? `Edit ${editing.jurisdiction}` : ""}</DialogTitle>
            <DialogDescription>A jurisdiction holds one rate per period: ranges for the same name can&apos;t overlap.</DialogDescription>
          </DialogHeader>
          {editing !== null ? (
            <TaxRateForm key={editing === "new" ? "new" : editing.id} rate={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function TaxRateForm({ rate, onDone }: { rate?: TaxRate; onDone: () => void }) {
  const queryClient = useQueryClient();
  const form = useZodForm(schema, { defaultValues: defaults(rate) });
  const [overlap, setOverlap] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) => {
      const body = {
        country: v.country,
        region: v.region,
        jurisdiction: v.jurisdiction,
        postal_code: v.postal_code || null,
        rate_bps: percentToBps(v.rate) ?? 0,
        effective_from: v.effective_from,
        effective_to: v.effective_to || null,
      };
      return rate
        ? unwrap(await api.PATCH("/api/v1/admin/tax/rates/{rate_id}", { params: { path: { rate_id: rate.id } }, body }))
        : unwrap(await api.POST("/api/v1/admin/tax/rates", { body }));
    },
    onMutate: () => setOverlap(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.tax.all });
      toast.success(rate ? "Rate saved" : "Rate added");
      onDone();
    },
  });

  return (
    <Form
      form={form}
      onSubmit={async (v) => {
        try {
          await save.mutateAsync(v);
        } catch (error) {
          // The exclusion constraint's 409: explain it in full beside the dates, mark both fields.
          if (error instanceof ApiError && error.code === TAX_OVERLAP_CODE) {
            setOverlap(error.message);
            form.setError("effective_from", { type: "server", message: "Overlaps another rate for this jurisdiction" }, { shouldFocus: true });
            form.setError("effective_to", { type: "server", message: "Overlaps another rate for this jurisdiction" });
            return;
          }
          throw error;
        }
      }}
      apiErrors={{ fieldMap: { rate_bps: "rate" } }}
    >
      <FormRootError />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="jurisdiction" label="Jurisdiction" autoComplete="off" placeholder="Los Angeles County" />
        <TextField name="rate" label="Rate (%)" inputMode="decimal" placeholder="9.5" />
        <TextField name="region" label="Region" autoComplete="off" placeholder="CA" />
        <TextField name="country" label="Country" autoComplete="off" maxLength={2} />
        <TextField name="postal_code" label="Postal code" autoComplete="off" description="Optional: a ZIP-level rate." />
      </div>
      {overlap ? (
        <Alert variant="destructive" role="alert">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>These dates overlap another rate</AlertTitle>
          <AlertDescription className="text-destructive">{overlap}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="effective_from" label="Effective from" type="date" description="First day, inclusive." />
        <TextField name="effective_to" label="Effective until" type="date" description="First day it no longer applies. Empty = open-ended." />
      </div>
      <SubmitButton pendingLabel="Saving…">{rate ? "Save rate" : "Add rate"}</SubmitButton>
    </Form>
  );
}
