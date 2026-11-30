"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";

import { queryKeys } from "@/lib/query-keys";
import { safeNext } from "@/lib/redirects";

/** Where to go after signing in: ?next= when it is a safe relative path, else the account. */
export function postAuthDestination(next: string | null | undefined, fallback = "/account"): string {
  if (!next) return fallback;
  return safeNext(next);
}

/** The current ?next= (validated) and a link to another auth page that keeps it. */
export function useNextParam() {
  const searchParams = useSearchParams();
  const raw = searchParams.get("next");
  const destination = postAuthDestination(raw);
  const withNext = (path: string) => (raw && destination !== "/" ? `${path}?next=${encodeURIComponent(destination)}` : path);
  return { destination, withNext };
}

/**
 * After the API set the session cookie (login, register, password reset): refetch the user and
 * the cart (a guest cart merges into the user's), go to the destination, and re-render server
 * components with the new cookie.
 */
export function useAfterSignIn() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async (destination: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.me }),
      queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
    ]);
    // Data cached for a previous session (or a signed-out visitor) must not leak into this one.
    queryClient.removeQueries({ queryKey: ["account"] });
    router.replace(destination);
    router.refresh();
  };
}
