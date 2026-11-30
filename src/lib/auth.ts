"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { api, type Schema } from "@/lib/api";
import { toApiError, unwrap } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";

export type User = Schema<"UserOut">;

/** GET /auth/me as a query function: the user, or null when signed out (401). */
export async function fetchMe(): Promise<User | null> {
  const result = await api.GET("/api/v1/auth/me");
  if (result.response.status === 401) return null;
  if (result.error !== undefined) throw toApiError(result.error, result.response);
  return result.data ?? null;
}

/**
 * The signed-in user, from the browser. `data` is the user, `null` when signed out, and
 * `undefined` while loading. For gating whole pages, use requireUser() in a server layout
 * (src/lib/auth-server.ts); this hook is for UI that changes with the session (header, menus).
 */
export function useMe() {
  const query = useQuery({ queryKey: queryKeys.me, queryFn: fetchMe, staleTime: 60_000 });
  return {
    ...query,
    user: query.data ?? null,
    isSignedIn: !!query.data,
    isAdmin: query.data?.role === "admin",
  };
}

/**
 * Sign out: POST /auth/logout (the API clears the httpOnly cookie), drop every cached query
 * (they may hold the old user's data), then go home and re-render server components.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/v1/auth/logout")),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(queryKeys.me, null);
      router.push("/");
      router.refresh();
    },
  });
}
