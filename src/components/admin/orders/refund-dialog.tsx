"use client";

import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { LockIcon, Undo2Icon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { TextareaField } from "@/components/admin/form-fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Money } from "@/components/ui/money";
import { adminKeys } from "@/lib/admin/keys";
import { centsToInput } from "@/lib/admin/money-input";
import { checkRefundAmount, type RefundableSummary } from "@/lib/admin/refund";
import { api, newIdempotencyKey, type Schema } from "@/lib/api";
import { ApiError, asApiError, CLIENT_ERROR_CODES, unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/money";

type RefundDialogProps = {
  orderId: number;
  orderNumber: string;
  summary: RefundableSummary;
  onRefunded?: (refund: Schema<"RefundOut">) => void;
  /** Called when the dialog opens or closes, so a parent can keep it mounted while it's open. */
  onOpenChange?: (open: boolean) => void;
};

/** The refund mutation's key, so the dialog can tell a request is in flight. */
export const refundMutationKey = (orderId: number) => ["admin", "refund", orderId] as const;

/**
 * How the dialog reacts to a failed refund request (the API hashes {order_id, amount_cents,
 * reason} under the Idempotency-Key):
 * - "ambiguous": the provider timed out or the request is still running, so the refund may yet
 *   go through. Keep the key and freeze the amount and reason, so a retry is the same request
 *   and can only resume it, never refund twice.
 * - "restart": a definitive answer that nothing was refunded (the provider refused, or the key
 *   was already used for a different request). Retrying with this key would only replay the
 *   failure, so the dialog takes a new key and the admin may change the amount.
 * - "fix": a validation error (e.g. more than is left). Nothing was saved under the key; the
 *   admin corrects the field and submits again.
 */
export type RefundFailureKind = "ambiguous" | "restart" | "fix";

const RESTART_CODES = new Set(["refund_failed", "idempotency_key_reused"]);
const AMBIGUOUS_CODES = new Set(["payment_provider_error", "request_in_progress", CLIENT_ERROR_CODES.network]);

export function classifyRefundFailure(error: ApiError): RefundFailureKind {
  if (RESTART_CODES.has(error.code)) return "restart";
  if (AMBIGUOUS_CODES.has(error.code) || error.status === 0 || error.status >= 500) return "ambiguous";
  return "fix";
}

function restartMessage(error: ApiError): string {
  if (error.code === "idempotency_key_reused") {
    return "Nothing was refunded: this attempt didn't match the dialog's earlier request. The dialog has been reset, so check the amount and submit again.";
  }
  return `${error.message.replace(/[.\s]+$/, "")}. Nothing was refunded. You can try again, with a different amount if needed.`;
}

/**
 * Refund part or all of an order's payment. One Idempotency-Key per dialog session: created
 * when the dialog opens and reused for every submit until it closes, so a retry after a timeout
 * or a 502 can never refund twice. The dialog can't be closed while a request is in flight
 * (reopening would mint a new key against a stale remaining amount). After a definitive
 * failure the key is replaced (see classifyRefundFailure). Shows what is left to refund, and
 * what will be left after.
 */
export function RefundDialog({ orderId, orderNumber, summary, onRefunded, onOpenChange }: RefundDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const pending = useIsMutating({ mutationKey: refundMutationKey(orderId) }) > 0;
  const disabled = summary.remaining_cents <= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Esc, an outside click or the close button can't abandon a refund that's being sent.
        if (!next && pending) return;
        setOpen(next);
        setIdempotencyKey(next ? newIdempotencyKey() : null);
        // An ambiguous attempt may have left a pending refund: once the dialog no longer holds a
        // retry, refresh the summary behind it.
        if (!next) void queryClient.invalidateQueries({ queryKey: adminKeys.orders.detail(orderId) });
      }}
    >
      <DialogTrigger render={<Button variant="outline" disabled={disabled} />}>
        <Undo2Icon aria-hidden /> Refund
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogClose
          disabled={pending}
          render={<Button variant="ghost" className="absolute top-2 right-2" size="icon-sm" disabled={pending} />}
        >
          <XIcon aria-hidden />
          <span className="sr-only">{pending ? "Close (wait for the refund to finish)" : "Close"}</span>
        </DialogClose>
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
            rotateKey={() => setIdempotencyKey(newIdempotencyKey())}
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
  summary: liveSummary,
  idempotencyKey,
  rotateKey,
  onDone,
}: {
  orderId: number;
  summary: RefundableSummary;
  idempotencyKey: string;
  rotateKey: () => void;
  onDone: (refund: Schema<"RefundOut">) => void;
}) {
  const queryClient = useQueryClient();
  // Set after an ambiguous failure: the retry must be the identical request. It holds the summary
  // the locked attempt was checked against. A refetch while the outcome is unknown counts that
  // attempt as pending and shrinks what's left, so checking the retry against it would refuse
  // the very request that has to be resent.
  const [lockedSummary, setLockedSummary] = useState<RefundableSummary | null>(null);
  const locked = lockedSummary !== null;
  const summary = lockedSummary ?? liveSummary;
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
    mutationKey: refundMutationKey(orderId),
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

  async function submit(values: z.output<typeof schema>) {
    const checkedAgainst = summary;
    try {
      await refund.mutateAsync(values);
    } catch (error) {
      const apiError = asApiError(error);
      const kind = classifyRefundFailure(apiError);
      if (kind === "ambiguous") {
        // The outcome isn't known yet: don't refresh the summary (see lockedSummary).
        setLockedSummary((current) => current ?? checkedAgainst);
        throw apiError;
      }
      // The outcome is known (nothing was refunded): refresh the summary behind the dialog.
      void queryClient.invalidateQueries({ queryKey: adminKeys.orders.detail(orderId) });
      if (kind === "restart") {
        rotateKey();
        setLockedSummary(null);
        throw new ApiError(
          {
            code: apiError.code,
            message: restartMessage(apiError),
            field: null,
          },
          apiError.status,
          apiError.requestId,
        );
      }
      throw apiError;
    }
  }

  return (
    <Form form={form} onSubmit={submit} apiErrors={{ fieldMap: { amount_cents: "amount" } }}>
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
      {locked ? (
        <p className="flex items-start gap-2 rounded-lg border p-3 text-sm" role="status">
          <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            The last attempt may still go through, so the amount and reason are locked: submitting again retries the same refund and
            can&apos;t refund twice.
          </span>
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <TextField
          name="amount"
          label={`Amount (${summary.currency})`}
          inputMode="decimal"
          autoComplete="off"
          readOnly={locked}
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
          disabled={locked}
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
      <TextareaField name="reason" label="Reason" rows={3} readOnly={locked} placeholder="Shown in the order timeline and audit log" />
      <SubmitButton pendingLabel="Refunding…">
        {preview.ok ? `Refund ${formatMoney(preview.cents, summary.currency)}` : "Refund"}
      </SubmitButton>
    </Form>
  );
}
