import { Suspense } from "react";

import { PageSkeleton } from "@/components/layout/require-user";
import { requireUser, type User } from "@/lib/auth-server";

type Children = React.ReactNode | ((user: User) => React.ReactNode);

/**
 * Every account page renders through this: it checks the session itself (layouts don't
 * re-render on client navigation, so the layout's RequireUser alone misses a session that
 * expired meanwhile), inside the page's own <Suspense>. The boundary has to be in the page:
 * on a navigation between account pages the layout's boundary is already mounted, so without
 * one here the side-nav click would block on /auth/me instead of showing the skeleton.
 *
 * Pass a function to get the user: client components that show it render from this server
 * copy, so the HTML matches the first client render even when the browser's useMe() cache
 * (the header fetches it) already holds the user by the time this boundary hydrates.
 */
export function AccountPage({ children, fallback = <PageSkeleton /> }: { children: Children; fallback?: React.ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}

async function SessionGate({ children }: { children: Children }) {
  const user = await requireUser();
  return <>{typeof children === "function" ? children(user) : children}</>;
}
