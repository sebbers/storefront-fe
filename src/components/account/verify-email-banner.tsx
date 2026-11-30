"use client";

import { Loader2Icon, MailWarningIcon } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useResendVerification } from "@/lib/account/hooks";
import type { User } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";

/** Shown until the signed-in user has verified their email; resends the link. */
export function VerifyEmailBanner({ user }: { user: User }) {
  const resend = useResendVerification();
  if (user.email_verified) return null;
  return (
    <Alert variant="warning">
      <MailWarningIcon aria-hidden />
      <AlertTitle>Verify your email</AlertTitle>
      <AlertDescription>
        <div>
          We sent a link to <strong className="text-foreground">{user.email}</strong>. Verify it so receipts and license keys reach you.
        </div>
        <Button
          className="mt-2"
          size="sm"
          variant="outline"
          disabled={resend.isPending}
          onClick={() =>
            resend.mutate(undefined, {
              onSuccess: (r) =>
                toast.success(r.status === "already_verified" ? "Your email is already verified." : `A new link is on its way to ${user.email}.`),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        >
          {resend.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Resend link
        </Button>
      </AlertDescription>
    </Alert>
  );
}
