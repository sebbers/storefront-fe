import { ShieldAlertIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/require-user";

import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth-server";

/**
 * The admin role check for a page or layout. Signed out (or an expired session): redirects to
 * /login?next=. Signed in as a customer: forbidden(), so src/app/admin/forbidden.tsx (the 403
 * page, <Forbidden />) renders instead of `children`. The API enforces the role on every call as
 * well; this is UX, not security.
 *
 * It reads the session, so it must sit inside <Suspense> (the admin layout provides one). Call it
 * from every page, not only the layout: layouts don't re-render on client-side navigation.
 */
export async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}

/**
 * What every admin page.tsx renders: the role check inside its own <Suspense>, so the page's
 * static shell (and instant client navigation) never waits on the session read.
 *
 *   export default function Page() {
 *     return <AdminPage><OrdersList /></AdminPage>;
 *   }
 */
export function AdminPage({ children, fallback }: { children: React.ReactNode; fallback?: React.ReactNode }) {
  return (
    <Suspense fallback={fallback ?? <PageSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

/** 403: signed in, but not an admin. Rendered by src/app/admin/forbidden.tsx. */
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
