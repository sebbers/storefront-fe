"use client";

import { MailCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { forgotPasswordSchema } from "@/lib/account/schemas";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

import { AuthHeading } from "./auth-heading";

/**
 * Ask for a reset link. The API always answers "sent" (it never reveals whether an email has an
 * account), so the confirmation is worded the same way.
 */
export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useZodForm(forgotPasswordSchema, { defaultValues: { email: "" } });

  async function onSubmit(values: { email: string }) {
    unwrap(await api.POST("/api/v1/auth/forgot-password", { body: values }));
    setSentTo(values.email);
  }

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status">
        <MailCheckIcon className="size-10 text-success" aria-hidden />
        <AuthHeading
          title="Check your email"
          description={
            <>
              If <strong className="text-foreground">{sentTo}</strong> has a Tillset account, a link to reset its password is on its way.
              The link works for a limited time.
            </>
          }
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
          <Link href="/login" className="inline-flex h-8 items-center px-2.5 text-sm font-medium underline underline-offset-4">
            Back to log in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Reset your password" description="Enter your account's email and we'll send you a link to set a new password." />
      <Form form={form} onSubmit={onSubmit} aria-label="Reset password">
        <FormRootError />
        <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" autoFocus />
        <SubmitButton size="lg" pendingLabel="Sending…">
          Send reset link
        </SubmitButton>
      </Form>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </>
  );
}
