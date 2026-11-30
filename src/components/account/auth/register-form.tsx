"use client";

import Link from "next/link";
import { useState } from "react";

import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { authErrorHint, type AuthHint as Hint } from "@/lib/account/auth-errors";
import { PASSWORD_MIN, registerSchema } from "@/lib/account/schemas";
import { useAfterSignIn, useNextParam } from "@/lib/account/use-auth-redirect";
import { track } from "@/lib/analytics";
import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

import { AuthHeading } from "./auth-heading";
import { AuthHint } from "./auth-hint";
import { GithubButton } from "./github-button";

/** Create an account. The API signs the new user in and emails a verification link. */
export function RegisterForm() {
  const { destination, withNext } = useNextParam();
  const afterSignIn = useAfterSignIn();
  const [hint, setHint] = useState<Hint>(null);
  const form = useZodForm(registerSchema, { defaultValues: { name: "", email: "", password: "" } });

  async function onSubmit(values: { name: string; email: string; password: string }) {
    setHint(null);
    try {
      unwrap(await api.POST("/api/v1/auth/register", { body: values }));
    } catch (error) {
      setHint(authErrorHint(asApiError(error).code));
      throw error;
    }
    track("signup", { method: "password" });
    await afterSignIn(destination);
  }

  return (
    <>
      <AuthHeading title="Create your Tillset account" description="Buy software, manage subscriptions and keep your license keys in one place." />
      <GithubButton next={destination} label="Sign up with GitHub" />
      <Form form={form} onSubmit={onSubmit} aria-label="Create account">
        <FormRootError />
        <TextField name="name" label="Name" autoComplete="name" description="Optional. Shown on receipts." />
        <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          description={`At least ${PASSWORD_MIN} characters.`}
        />
        <AuthHint hint={hint} loginHref={withNext("/login")} />
        <SubmitButton size="lg" pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </Form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={withNext("/login")} className="font-medium text-foreground underline underline-offset-4">
          Log in
        </Link>
      </p>
    </>
  );
}
