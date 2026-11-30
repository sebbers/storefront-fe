"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Undo2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { TextareaField } from "@/components/admin/form-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Money } from "@/components/ui/money";
import { adminKeys } from "@/lib/admin/keys";
import { centsToInput } from "@/lib/admin/money-input";
import { checkRefundAmount, type RefundableSummary } from "@/lib/admin/refund";
import { api, newIdempotencyKey, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";

type RefundDialogProps = {
  orderId: number;
  orderNumber: string;
  summary: RefundableSummary;
  onRefunded?: (refund: Schema<"RefundOut">) => void;
};

/**
 * Refund part or all of an order's payment. One Idempotency-Key per dialog session: created
 * when the dialog opens and reused for every submit until it closes, so a retry after a timeout
 * or a 502 can never refund twice. Shows what is left to refund, and what will be left after.
 */
export function RefundDialog({ orderId, orderNumber, summary, onRefunded }: RefundDialogProps) {
  const [open, setOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const disabled = summary.remaining_cents <= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setIdempotencyKey(next ? newIdempotencyKey() : null);
      }}
    >
      <DialogTrigger render={<Button variant="outline" disabled={disabled} />}>
        <Undo2Icon aria-hidden /> Refund
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refund order {orderNumber}</DialogTitle>
          <DialogDescription>
            The money goes back to the customer&apos;s original payment method. A full refund also revokes the order&apos;s
            license keys.
          </DialogDescription>
        </DialogHeader>
        {open && idempotencyKey ? (
          <RefundForm
            orderId={orderId}
            summary={summary}
            idempotencyKey={idempotencyKey}
            onDone={(refund) => {
              setOpen(false);
              setIdempotencyKey(null);
              onRefunded?.(refund);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function RefundForm({
  orderId,
  summary,
  idempotencyKey,
  onDone,
}: {
  orderId: number;
  summary: RefundableSummary;
  idempotencyKey: string;
  onDone: (refund: Schema<"RefundOut">) => void;
}) {
  const queryClient = useQueryClient();
  const schema = useMemo(
    () =>
      z.object({
        amount: z.string().transform((value, ctx) => {
          const check = checkRefundAmount(value, summary);
          if (!check.ok) {
            ctx.addIssue({ code: "custom", message: check.message });
            return z.NEVER;
          }
          return check.cents;
        }),
        reason: z.string().trim().max(500, "At most 500 characters"),
      }),
    [summary],
  );
  const form = useZodForm(schema, { defaultValues: { amount: "", reason: "" } });
  const amount = useWatch({ control: form.control, name: "amount" });
  const preview = checkRefundAmount(amount ?? "", summary);

  const refund = useMutation({
    mutationFn: async (values: z.output<typeof schema>) =>
      unwrap(
        await api.POST("/api/v1/admin/orders/{order_id}/refunds", {
          params: { path: { order_id: orderId }, header: { "Idempotency-Key": idempotencyKey } },
          body: { amount_cents: values.amount, reason: values.reason },
        }),
      ),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.orders.detail(orderId) });
      void queryClient.invalidateQueries({ queryKey: adminKeys.orders.all, refetchType: "inactive" });
      toast.success(
        result.status === "failed"
          ? `The refund failed: ${result.failure_message ?? "the provider refused it"}`
          : `Refunded ${formatMoney(result.amount_cents, result.currency)}`,
      );
      onDone(result);
    },
  });

  return (
    <Form form={form} onSubmit={(values) => refund.mutateAsync(values)} apiErrors={{ fieldMap: { amount_cents: "amount" } }}>
      <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Paid</dt>
          <dd>
            <Money cents={summary.paid_cents} currency={summary.currency} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Refunded</dt>
          <dd>
            <Money cents={summary.refunded_cents + summary.pending_cents} currency={summary.currency} />
            {summary.pending_cents > 0 ? <span className="block text-xs text-muted-foreground">incl. pending</span> : null}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Remaining refundable</dt>
          <dd className="font-semibold" data-testid="remaining-refundable">
            <Money cents={summary.remaining_cents} currency={summary.currency} />
          </dd>
        </div>
      </dl>
      <FormRootError />
      <div className="flex flex-col gap-2">
        <TextField
          name="amount"
          label={`Amount (${summary.currency})`}
          inputMode="decimal"
          autoComplete="off"
          placeholder={centsToInput(summary.remaining_cents, summary.currency)}
          description={
            preview.ok ? (
              <span aria-live="polite">
                {formatMoney(preview.remainingAfter, summary.currency)} will remain refundable after this refund.
              </span>
            ) : (
              "A partial amount, or the full remaining amount."
            )
          }
        />
        <Button
          type="button"
          variant="link"
          size="sm"
          className="self-start px-0"
          onClick={() =>
            form.setValue("amount", centsToInput(summary.remaining_cents, summary.currency), {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
        >
          Refund the full remaining {formatMoney(summary.remaining_cents, summary.currency)}
        </Button>
      </div>
      <TextareaField name="reason" label="Reason" rows={3} placeholder="Shown in the order timeline and audit log" />
      <SubmitButton pendingLabel="Refunding…">
        {preview.ok ? `Refund ${formatMoney(preview.cents, summary.currency)}` : "Refund"}
      </SubmitButton>
    </Form>
  );
}
