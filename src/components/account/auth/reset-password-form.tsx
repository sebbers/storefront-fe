"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { PASSWORD_MIN, resetPasswordSchema } from "@/lib/account/schemas";
import { useAfterSignIn } from "@/lib/account/use-auth-redirect";
import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

import { AuthHeading } from "./auth-heading";

/**
 * Set a new password from an emailed link. On success the API signs out every other session
 * and signs this browser in. token_invalid (expired, used or unknown link) goes to the form's
 * root error with a link to request a new one.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const afterSignIn = useAfterSignIn();
  const [linkInvalid, setLinkInvalid] = useState(false);
  const form = useZodForm(resetPasswordSchema, { defaultValues: { password: "", confirm: "" } });

  async function onSubmit(values: { password: string }) {
    setLinkInvalid(false);
    try {
      unwrap(await api.POST("/api/v1/auth/reset-password", { body: { token, password: values.password } }));
    } catch (error) {
      if (asApiError(error).code === "token_invalid") setLinkInvalid(true);
      throw error;
    }
    toast.success("Password changed. You're signed in.");
    await afterSignIn("/account");
  }

  return (
    <>
      <AuthHeading title="Choose a new password" description="This signs you out everywhere else." />
      <Form form={form} onSubmit={onSubmit} aria-label="Choose a new password">
        <FormRootError />
        {linkInvalid ? (
          <p className="text-sm text-muted-foreground">
            <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
              Request a new reset link
            </Link>
          </p>
        ) : null}
        <TextField
          name="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          description={`At least ${PASSWORD_MIN} characters.`}
          autoFocus
        />
        <TextField name="confirm" label="Repeat new password" type="password" autoComplete="new-password" />
        <SubmitButton size="lg" pendingLabel="Saving…">
          Set new password
        </SubmitButton>
      </Form>
    </>
  );
}
