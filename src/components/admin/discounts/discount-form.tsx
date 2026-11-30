"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { CheckboxField, SelectField } from "@/components/admin/form-fields";
import { ProductMultiSelect } from "@/components/admin/product-picker";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { isoToLocalInput, localInputToIso } from "@/lib/admin/datetime-local";
import { adminKeys } from "@/lib/admin/keys";
import { centsToInput, parseMoneyInput } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

type Discount = Schema<"DiscountOut">;

const optionalCount = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 2_147_483_647), "Enter a whole number of at least 1, or leave empty");

const schema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Enter a code")
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, dashes and underscores"),
    kind: z.enum(["percent", "amount"]),
    percent_off: z.string().trim(),
    amount_off: z.string().trim(),
    starts_at: z.string(),
    ends_at: z.string(),
    max_redemptions: optionalCount,
    per_customer_limit: optionalCount,
    min_subtotal: z.string().trim(),
    duration: z.enum(["once", "repeating", "forever"]),
    duration_periods: optionalCount,
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "percent" && !(/^\d+$/.test(v.percent_off) && Number(v.percent_off) >= 1 && Number(v.percent_off) <= 100)) {
      ctx.addIssue({ code: "custom", path: ["percent_off"], message: "Enter a whole percent from 1 to 100" });
    }
    if (v.kind === "amount") {
      const parsed = parseMoneyInput(v.amount_off, "USD");
      if (!parsed.ok) ctx.addIssue({ code: "custom", path: ["amount_off"], message: parsed.message });
      else if (parsed.cents <= 0) ctx.addIssue({ code: "custom", path: ["amount_off"], message: "The amount must be more than 0" });
    }
    if (v.min_subtotal !== "" && !parseMoneyInput(v.min_subtotal, "USD").ok) {
      ctx.addIssue({ code: "custom", path: ["min_subtotal"], message: "Enter an amount like 25.00, or leave empty" });
    }
    if (v.starts_at && v.ends_at && new Date(v.ends_at) <= new Date(v.starts_at)) {
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: "The end must be after the start" });
    }
    if (v.duration === "repeating" && v.duration_periods === "") {
      ctx.addIssue({ code: "custom", path: ["duration_periods"], message: "How many billing periods?" });
    }
  });

type Values = z.input<typeof schema>;

function defaults(d?: Discount): Values {
  return {
    code: d?.code ?? "",
    kind: d?.kind ?? "percent",
    percent_off: d?.percent_off ? String(d.percent_off) : "",
    amount_off: d?.amount_off_cents ? centsToInput(d.amount_off_cents, d.currency ?? "USD") : "",
    starts_at: isoToLocalInput(d?.starts_at),
    ends_at: isoToLocalInput(d?.ends_at),
    max_redemptions: d?.max_redemptions ? String(d.max_redemptions) : "",
    per_customer_limit: d?.per_customer_limit ? String(d.per_customer_limit) : "",
    min_subtotal: d?.min_subtotal_cents ? centsToInput(d.min_subtotal_cents, d.currency ?? "USD") : "",
    duration: d?.duration ?? "once",
    duration_periods: d?.duration_periods ? String(d.duration_periods) : "",
    active: d?.active ?? true,
  };
}

/** Form values -> the API body (shared by create and update). */
export function discountBody(v: z.output<typeof schema>) {
  const int = (s: string) => (s === "" ? null : Number(s));
  const money = (s: string) => {
    const parsed = parseMoneyInput(s, "USD");
    return parsed.ok ? parsed.cents : 0;
  };
  return {
    code: v.code,
    kind: v.kind,
    percent_off: v.kind === "percent" ? Number(v.percent_off) : null,
    amount_off_cents: v.kind === "amount" ? money(v.amount_off) : null,
    starts_at: localInputToIso(v.starts_at),
    ends_at: localInputToIso(v.ends_at),
    max_redemptions: int(v.max_redemptions),
    per_customer_limit: int(v.per_customer_limit),
    min_subtotal_cents: v.min_subtotal === "" ? 0 : money(v.min_subtotal),
    duration: v.duration,
    duration_periods: v.duration === "repeating" ? int(v.duration_periods) : null,
    active: v.active,
  };
}

export function DiscountForm({ discount, onDone }: { discount?: Discount; onDone: (d: Discount) => void }) {
  const queryClient = useQueryClient();
  const form = useZodForm(schema, { defaultValues: defaults(discount) });
  const kind = useWatch({ control: form.control, name: "kind" });
  const duration = useWatch({ control: form.control, name: "duration" });
  const [productIds, setProductIds] = useState<number[]>(discount?.product_ids ?? []);

  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) => {
      const body = discountBody(v);
      if (!discount) {
        return unwrap(await api.POST("/api/v1/admin/discounts", { body: { ...body, product_ids: productIds } }));
      }
      let updated = unwrap(
        await api.PATCH("/api/v1/admin/discounts/{discount_id}", { params: { path: { discount_id: discount.id } }, body }),
      );
      const before = [...discount.product_ids].sort().join(",");
      if ([...productIds].sort().join(",") !== before) {
        updated = unwrap(
          await api.PUT("/api/v1/admin/discounts/{discount_id}/products", {
            params: { path: { discount_id: discount.id } },
            body: { product_ids: productIds },
          }),
        );
      }
      return updated;
    },
    onSuccess: (d) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.discounts.all });
      toast.success(discount ? `Saved ${d.code}` : `Created ${d.code}`);
      onDone(d);
    },
  });

  return (
    <Form
      form={form}
      onSubmit={(v) => save.mutateAsync(v)}
      apiErrors={{ fieldMap: { amount_off_cents: "amount_off", min_subtotal_cents: "min_subtotal" } }}
    >
      <FormRootError />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="code" label="Code" autoComplete="off" placeholder="SPRING25" description="Customers type this at checkout; not case-sensitive." />
        <SelectField
          name="kind"
          label="Type"
          options={[
            { value: "percent", label: "Percent off" },
            { value: "amount", label: "Amount off" },
          ]}
        />
        {kind === "percent" ? (
          <TextField name="percent_off" label="Percent off" inputMode="numeric" placeholder="25" />
        ) : (
          <TextField name="amount_off" label="Amount off (USD)" inputMode="decimal" placeholder="10.00" />
        )}
        <TextField name="min_subtotal" label="Minimum subtotal (USD)" inputMode="decimal" placeholder="Optional" />
        <TextField name="starts_at" label="Starts" type="datetime-local" description="Your local time. Empty = now." />
        <TextField name="ends_at" label="Ends" type="datetime-local" description="Empty = never expires." />
        <TextField name="max_redemptions" label="Total redemptions limit" inputMode="numeric" placeholder="Unlimited" />
        <TextField name="per_customer_limit" label="Per customer limit" inputMode="numeric" placeholder="Unlimited" />
        <SelectField
          name="duration"
          label="On subscriptions"
          options={[
            { value: "once", label: "First payment only" },
            { value: "repeating", label: "Several billing periods" },
            { value: "forever", label: "Every payment" },
          ]}
        />
        {duration === "repeating" ? <TextField name="duration_periods" label="Billing periods" inputMode="numeric" /> : null}
      </div>
      <ProductMultiSelect
        label="Applies to"
        description="Leave empty to apply to every product."
        value={productIds}
        onChange={setProductIds}
      />
      <CheckboxField name="active" label="Active" description="Inactive codes are refused at checkout." />
      <SubmitButton pendingLabel="Saving…">{discount ? "Save discount" : "Create discount"}</SubmitButton>
    </Form>
  );
}
