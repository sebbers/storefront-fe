import { redirect } from "next/navigation";

import { postAuthDestination } from "@/lib/account/use-auth-redirect";
import { getCurrentUser } from "@/lib/auth-server";

/**
 * Login and register are for signed-out visitors: a signed-in one goes straight on to ?next=
 * (or the account). Reads the session, so it renders inside <Suspense>.
 */
export async function SignedInRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (user) {
    const next = typeof params.next === "string" ? params.next : null;
    redirect(postAuthDestination(next));
  }
  return null;
}
