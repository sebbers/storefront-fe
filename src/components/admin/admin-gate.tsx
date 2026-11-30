import { ShieldAlertIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth-server";

/**
 * The admin role check for a page or layout. Signed out (or an expired session): redirects to
 * /login?next=. Signed in as a customer: renders the 403 page instead of `children`. The API
 * enforces the role on every call as well; this is UX, not security.
 *
 * It reads the session, so it must sit inside <Suspense> (the admin layout provides one). Call it
 * from every page, not only the layout: layouts don't re-render on client-side navigation.
 */
export async function AdminGate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role !== "admin") return <Forbidden />;
  return <>{children}</>;
}

/** 403: signed in, but not an admin. */
export function Forbidden() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center" role="alert">
      <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <ShieldAlertIcon className="size-6" aria-hidden />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-sm font-medium text-muted-foreground">Error 403</p>
        <h1 className="text-2xl font-semibold">You don&apos;t have access to the admin console</h1>
        <p className="text-sm text-muted-foreground">
          This area is for Tillset administrators. If you think you should have access, ask an administrator to
          change your role.
        </p>
      </div>
      <Link href="/account" className={buttonVariants({ variant: "outline" })}>
        Go to your account
      </Link>
    </div>
  );
}
