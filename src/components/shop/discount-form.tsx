"use client";

import { TagIcon, XIcon } from "lucide-react";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import { Form, FormField, FormRootError, SubmitButton, useZodForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ApiError, asApiError, errorMessage } from "@/lib/errors";
import { useApplyDiscount, useRemoveDiscount } from "@/lib/shop/cart";
import { DISCOUNT_ERROR_MESSAGES, discountErrorFromThrown, discountErrorMessage } from "@/lib/shop/discount-errors";
import type { CartOut } from "@/lib/shop/types";

const schema = z.object({ code: z.string().trim().min(1, "Enter a discount code").max(64, "Codes are at most 64 characters") });

/**
 * The discount code field. API failures (discount_expired, discount_minimum_not_met, ...) are
 * shown under the field in plain words; a code already on the cart shows as a chip with Remove,
 * plus a warning when it no longer applies (cart.discount_error).
 */
export function DiscountForm({ cart }: { cart: CartOut }) {
  const apply = useApplyDiscount();
  const remove = useRemoveDiscount();
  const form = useZodForm(schema, { defaultValues: { code: "" } });

  async function onSubmit({ code }: { code: string }) {
    try {
      await apply.mutateAsync({ code });
      form.reset({ code: "" });
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.code in DISCOUNT_ERROR_MESSAGES || apiError.field === "code") {
        // Same error, friendlier words, pinned to the code input.
        throw new ApiError(
          { code: apiError.code, message: discountErrorFromThrown(apiError), field: "code" },
          apiError.status,
          apiError.requestId,
        );
      }
      throw apiError;
    }
  }

  if (cart.discount_code) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <TagIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate font-mono font-medium">{cart.discount_code}</span>
            {!cart.discount_error ? <span className="text-xs text-success">applied</span> : null}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => remove.mutate()}
            disabled={remove.isPending}
            aria-label={`Remove discount code ${cart.discount_code}`}
          >
            <XIcon aria-hidden /> Remove
          </Button>
        </div>
        {cart.discount_error ? (
          <p role="status" className="text-sm text-warning">
            {discountErrorMessage(cart.discount_error.code, cart.discount_error.message)} It isn&apos;t included in your total.
          </p>
        ) : null}
        {remove.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(remove.error)}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <Form form={form} onSubmit={onSubmit} className="gap-3">
      <FormRootError />
      <FormField
        name="code"
        label="Discount code"
        render={({ field, controlProps }) => (
          <div className="flex gap-2">
            <Input
              {...field}
              {...controlProps}
              value={field.value ?? ""}
              placeholder="e.g. WELCOME10"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="flex-1"
            />
            <SubmitButton variant="outline" pendingLabel="Applying…" className="text-foreground">
              Apply
            </SubmitButton>
          </div>
        )}
      />
    </Form>
  );
}
