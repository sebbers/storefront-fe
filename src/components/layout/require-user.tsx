import { requireAdmin, requireUser } from "@/lib/auth-server";

import { Skeleton } from "@/components/ui/skeleton";

/**
 * Renders `children` only for a signed-in user (or an admin, with `admin`); otherwise redirects
 * to /login?next=<path> (a non-admin gets the 403 page, see requireAdmin). It reads the session, so with Cache
 * Components it must sit inside <Suspense>: the layouts render their chrome (side nav)
 * immediately and stream the page in behind <PageSkeleton />.
 *
 *   <Suspense fallback={<PageSkeleton />}>
 *     <RequireUser>{children}</RequireUser>
 *   </Suspense>
 */
export async function RequireUser({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  if (admin) await requireAdmin();
  else await requireUser();
  return <>{children}</>;
}

/** Generic page placeholder: header, a few cards, a table. Use as a loading.tsx or Suspense fallback. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
