"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { accountKeys } from "@/lib/account/keys";
import { redeemSchema } from "@/lib/account/schemas";
import { api, newIdempotencyKey, type Schema } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

type Redeemed = Schema<"RedeemOut">;

const GRANT: Record<Redeemed["price_kind"], string> = {
  one_time: "It's yours to keep. Any license key and download are on the order.",
  recurring: "Your subscription has started. Manage it under Subscriptions.",
  usage: "Your usage-based plan is active. Usage shows up under Usage.",
};

/**
 * Redeem a single-use code. POST /account/redeem is idempotent: the key is made once per code
 * typed, so a double submit or a retry after a network error never redeems twice, and a new
 * code gets a new key.
 */
export function RedeemPage() {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<Redeemed | null>(null);
  const attempt = useRef<{ code: string; key: string } | null>(null);
  const form = useZodForm(redeemSchema, { defaultValues: { code: "" } });

  async function onSubmit({ code }: { code: string }) {
    if (attempt.current?.code !== code) attempt.current = { code, key: newIdempotencyKey() };
    try {
      const redeemed = unwrap(
        await api.POST("/api/v1/account/redeem", { body: { code }, params: { header: { "Idempotency-Key": attempt.current.key } } }),
      );
      attempt.current = null;
      setResult(redeemed);
      toast.success(`${redeemed.product_name} redeemed.`);
      void queryClient.invalidateQueries({ queryKey: accountKeys.all });
    } catch (error) {
      // A definite answer (already used, unknown code) ends this attempt; a network error or 5xx keeps the key for the retry.
      if (asApiError(error).isClientError) attempt.current = null;
      throw error;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Redeem a code" description="Got a code from a reseller or a gift? Enter it to add the product to your account." />
      <Card className="max-w-xl">
        <CardContent>
          {result ? (
            <div className="flex flex-col gap-4" role="status">
              <div className="flex items-start gap-3">
                <CircleCheckIcon className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
                <div className="flex flex-col gap-1">
                  <h2 className="text-lg font-semibold">{result.product_name} is now on your account</h2>
                  <p className="text-sm text-muted-foreground">{GRANT[result.price_kind] ?? GRANT.one_time}</p>
                  <p className="text-sm text-muted-foreground">
                    Code <span className="font-mono">{result.code}</span> · order <span className="font-mono">{result.order_number}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/account/orders/${encodeURIComponent(result.order_number)}`} className={buttonVariants()}>
                  View order
                </Link>
                {result.price_kind === "recurring" ? (
                  <Link href="/account/subscriptions" className={buttonVariants({ variant: "outline" })}>
                    Subscriptions
                  </Link>
                ) : null}
                <Button
                  variant="ghost"
                  onClick={() => {
                    setResult(null);
                    form.reset({ code: "" });
                  }}
                >
                  Redeem another code
                </Button>
              </div>
            </div>
          ) : (
            <Form form={form} onSubmit={onSubmit} aria-label="Redeem a code">
              <FormRootError />
              <TextField
                name="code"
                label="Code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                description="Case, spaces and dashes don't matter."
              />
              <SubmitButton pendingLabel="Redeeming…" className="w-fit">
                Redeem
              </SubmitButton>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
