import Link from "next/link";

import type { AuthHint as Hint } from "@/lib/account/auth-errors";

/** The follow-up line under an auth form for some error codes (see authErrorHint). */
export function AuthHint({ hint, loginHref = "/login" }: { hint: Hint; loginHref?: string }) {
  if (hint === "reset_password") {
    return (
      <p className="text-sm text-muted-foreground">
        Forgot your password?{" "}
        <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
          Reset it
        </Link>{" "}
        to sign in right away.
      </p>
    );
  }
  if (hint === "log_in") {
    return (
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={loginHref} className="font-medium text-foreground underline underline-offset-4">
          Log in
        </Link>{" "}
        or{" "}
        <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
          reset your password
        </Link>
        .
      </p>
    );
  }
  if (hint === "wait") {
    return <p className="text-sm text-muted-foreground">Wait a minute before trying again.</p>;
  }
  return null;
}
