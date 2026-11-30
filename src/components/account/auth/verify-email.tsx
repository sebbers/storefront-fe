"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon, CircleXIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { accountKeys } from "@/lib/account/keys";
import { useResendVerification } from "@/lib/account/hooks";
import { useMe } from "@/lib/auth";
import { api } from "@/lib/api";
import { asApiError, errorMessage, unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";

import { AuthHeading } from "./auth-heading";

/**
 * Consume a verification (or email-change) link. The POST runs as a query so it fires once per
 * token, even under Strict Mode's double effects: a second POST of a used token would fail.
 */
export function VerifyEmail({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const verify = useQuery({
    queryKey: accountKeys.verifyEmail(token),
    queryFn: async () => unwrap(await api.POST("/api/v1/auth/verify-email", { body: { token } })),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });

  useEffect(() => {
    if (verify.isSuccess) void queryClient.invalidateQueries({ queryKey: queryKeys.me });
  }, [verify.isSuccess, queryClient]);

  if (verify.isPending) {
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="status">
        <Loader2Icon className="size-8 animate-spin text-muted-foreground" aria-hidden />
        <AuthHeading title="Verifying your email…" />
      </div>
    );
  }

  if (verify.isError) {
    const invalid = asApiError(verify.error).code === "token_invalid";
    return (
      <div className="flex flex-col items-center gap-4 text-center" role="alert">
        <CircleXIcon className="size-10 text-destructive" aria-hidden />
        <AuthHeading
          title={invalid ? "This link has expired" : "We couldn't verify your email"}
          description={invalid ? "Verification links work once and for a limited time. Send yourself a new one." : errorMessage(verify.error)}
        />
        {invalid ? <ResendForSignedIn /> : <Button onClick={() => verify.refetch()}>Try again</Button>}
      </div>
    );
  }

  const changed = verify.data.status === "email_changed";
  return (
    <div className="flex flex-col items-center gap-4 text-center" role="status">
      <CircleCheckIcon className="size-10 text-success" aria-hidden />
      <AuthHeading
        title={changed ? "Email address changed" : "Email verified"}
        description={
          <>
            {changed ? "Your account now uses " : "Thanks for confirming "}
            <strong className="text-foreground">{verify.data.email}</strong>.
            {changed ? " Other devices were signed out." : null}
          </>
        }
      />
      <Link href="/account" className={buttonVariants()}>
        Go to your account
      </Link>
    </div>
  );
}

/** Signed in: a resend button. Signed out: log in first (resending needs the session). */
function ResendForSignedIn() {
  const { isSignedIn, isPending } = useMe();
  const resend = useResendVerification();
  if (isPending) return null;
  if (!isSignedIn) {
    return (
      <Link href="/login?next=%2Faccount" className={buttonVariants()}>
        Log in to send a new link
      </Link>
    );
  }
  return (
    <Button
      disabled={resend.isPending}
      onClick={() =>
        resend.mutate(undefined, {
          onSuccess: (r) => toast.success(r.status === "already_verified" ? "Your email is already verified." : "A new link is on its way."),
          onError: (e) => toast.error(errorMessage(e)),
        })
      }
    >
      {resend.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      Send a new link
    </Button>
  );
}
