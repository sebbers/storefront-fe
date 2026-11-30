"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { InfoIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { SelectField } from "@/components/admin/form-fields";
import { Section } from "@/components/admin/section";
import { StatusBadge } from "@/components/admin/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Price } from "@/components/ui/money";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminKeys } from "@/lib/admin/keys";
import { intField, moneyField } from "@/lib/admin/schemas";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatPrice } from "@/lib/money";

type Product = Schema<"AdminProductOut">;
type AdminPrice = Schema<"AdminPriceOut">;

const priceSchema = z
  .object({
    amount: moneyField("USD"),
    kind: z.enum(["one_time", "recurring"]),
    interval: z.enum(["", "month", "year"]),
    interval_count: intField(1, 12),
    trial_days: intField(0, 365),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "recurring" && !v.interval) ctx.addIssue({ code: "custom", path: ["interval"], message: "Choose a billing interval" });
  });

export function ProductPrices({ product }: { product: Product }) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const prices = [...product.prices].sort((a, b) => Number(b.active) - Number(a.active) || b.id - a.id);

  function replacePrice(price: AdminPrice) {
    queryClient.setQueryData<Product>(adminKeys.products.detail(product.id), (old) =>
      old ? { ...old, prices: [...old.prices.filter((p) => p.id !== price.id), price] } : old,
    );
    void queryClient.invalidateQueries({ queryKey: adminKeys.products.all, refetchType: "inactive" });
  }

  return (
    <Section
      title="Prices"
      description="One-time and recurring prices customers can choose from."
      actions={
        adding ? null : (
          <Button size="sm" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden /> Add price
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Alert variant="info">
          <InfoIcon aria-hidden />
          <AlertDescription>
            Prices can&apos;t be edited. To change one, add a new price and deactivate the old one: past orders and
            existing subscriptions keep the price they were charged.
          </AlertDescription>
        </Alert>
        {adding ? (
          <NewPriceForm
            productId={product.id}
            onDone={(price) => {
              if (price) replacePrice(price);
              setAdding(false);
            }}
          />
        ) : null}
        {prices.length === 0 ? (
          <EmptyState title="No prices yet" description="Add a price before setting the product active." />
        ) : (
          <Table>
            <caption className="sr-only">Prices</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Price</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {prices.map((price) => (
                <TableRow key={price.id}>
                  <TableCell>
                    <Price price={price} showDetails />
                  </TableCell>
                  <TableCell>{price.kind === "recurring" ? "Recurring" : "One-time"}</TableCell>
                  <TableCell>
                    <StatusBadge status={price.active ? "active" : "inactive"} />
                  </TableCell>
                  <TableCell>
                    <DateTime value={price.created_at} />
                  </TableCell>
                  <TableCell className="text-right">
                    {price.active ? (
                      <ConfirmAction
                        trigger="Deactivate"
                        triggerLabel={`Deactivate ${formatPrice(price)}`}
                        title={`Deactivate ${formatPrice(price)}?`}
                        description="New customers can't choose it any more. Existing subscriptions keep renewing at this price. This can't be undone: add a new price to sell it again."
                        confirmLabel="Deactivate price"
                        pendingLabel="Deactivating…"
                        destructive
                        onConfirm={async () => {
                          const updated = unwrap(
                            await api.POST("/api/v1/admin/prices/{price_id}/deactivate", { params: { path: { price_id: price.id } } }),
                          );
                          replacePrice(updated);
                          toast.success("Price deactivated");
                        }}
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Section>
  );
}

function NewPriceForm({ productId, onDone }: { productId: number; onDone: (price: AdminPrice | null) => void }) {
  const form = useZodForm(priceSchema, {
    defaultValues: { amount: "", kind: "one_time", interval: "", interval_count: "1", trial_days: "0" },
  });
  const kind = useWatch({ control: form.control, name: "kind" });
  const create = useMutation({
    mutationFn: async (v: z.output<typeof priceSchema>) =>
      unwrap(
        await api.POST("/api/v1/admin/products/{product_id}/prices", {
          params: { path: { product_id: productId } },
          body: {
            amount_cents: v.amount,
            currency: "USD",
            kind: v.kind,
            interval: v.kind === "recurring" ? (v.interval as "month" | "year") : null,
            interval_count: v.kind === "recurring" ? v.interval_count : 1,
            trial_days: v.kind === "recurring" ? v.trial_days : 0,
          },
        }),
      ),
    onSuccess: (price) => {
      toast.success(`Added ${formatPrice(price)}`);
      onDone(price);
    },
  });

  return (
    <Form
      form={form}
      onSubmit={(v) => create.mutateAsync(v)}
      apiErrors={{ fieldMap: { amount_cents: "amount" } }}
      className="rounded-lg border p-4"
      aria-label="New price"
    >
      <FormRootError />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <TextField name="amount" label="Amount (USD)" inputMode="decimal" placeholder="49.00" autoComplete="off" />
        <SelectField
          name="kind"
          label="Kind"
          options={[
            { value: "one_time", label: "One-time" },
            { value: "recurring", label: "Recurring" },
          ]}
        />
        {kind === "recurring" ? (
          <>
            <SelectField
              name="interval"
              label="Billed every"
              placeholder="Choose…"
              options={[
                { value: "month", label: "Month" },
                { value: "year", label: "Year" },
              ]}
            />
            <TextField name="interval_count" label="Interval count" inputMode="numeric" description="2 = every 2 months" />
            <TextField name="trial_days" label="Trial days" inputMode="numeric" />
          </>
        ) : null}
      </div>
      <div className="flex gap-2">
        <SubmitButton pendingLabel="Adding…">Add price</SubmitButton>
        <Button type="button" variant="ghost" onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}
