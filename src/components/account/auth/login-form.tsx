"use client";

import { CircleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { authErrorHint, oauthErrorMessage, type AuthHint as Hint } from "@/lib/account/auth-errors";
import { loginSchema } from "@/lib/account/schemas";
import { useAfterSignIn, useNextParam } from "@/lib/account/use-auth-redirect";
import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

import { AuthHeading } from "./auth-heading";
import { AuthHint } from "./auth-hint";
import { GithubButton } from "./github-button";

/**
 * Email + password sign-in. Errors: invalid_credentials (wrong email or password, one message
 * for both), account_locked (too many failures: offer a reset), rate_limited; a 422 naming a
 * field goes under that field. ?error= shows why a GitHub sign-in came back here.
 */
export function LoginForm() {
  const searchParams = useSearchParams();
  const oauthError = oauthErrorMessage(searchParams.get("error"));
  const { destination, withNext } = useNextParam();
  const afterSignIn = useAfterSignIn();
  const [hint, setHint] = useState<Hint>(null);
  const form = useZodForm(loginSchema, { defaultValues: { email: "", password: "" } });

  async function onSubmit(values: { email: string; password: string }) {
    setHint(null);
    try {
      unwrap(await api.POST("/api/v1/auth/login", { body: values }));
    } catch (error) {
      setHint(authErrorHint(asApiError(error).code));
      throw error;
    }
    await afterSignIn(destination);
  }

  return (
    <>
      <AuthHeading title="Log in to Tillset" description="Your orders, license keys and subscriptions." />
      {oauthError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden />
          <AlertDescription className="text-destructive">{oauthError}</AlertDescription>
        </Alert>
      ) : null}
      <GithubButton next={destination} />
      <Form form={form} onSubmit={onSubmit} aria-label="Log in">
        <FormRootError />
        <TextField name="email" label="Email" type="email" autoComplete="email" inputMode="email" autoFocus />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          description={
            <Link href="/forgot-password" className="underline underline-offset-4 hover:text-foreground">
              Forgot your password?
            </Link>
          }
        />
        <AuthHint hint={hint} />
        <SubmitButton size="lg" pendingLabel="Logging in…">
          Log in
        </SubmitButton>
      </Form>
      <p className="text-center text-sm text-muted-foreground">
        New to Tillset?{" "}
        <Link href={withNext("/register")} className="font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </>
  );
}
