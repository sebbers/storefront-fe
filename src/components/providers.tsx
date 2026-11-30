"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { track } from "@/lib/analytics";
import { asApiError } from "@/lib/errors";

/**
 * TanStack Query defaults:
 * - 30 s staleTime: navigating back to a page doesn't refetch immediately.
 * - Don't retry 4xx (401, 404, validation): the same request will fail the same way. Retry
 *   network and 5xx failures twice.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => !asApiError(error).isClientError && failureCount < 2,
      },
      mutations: { retry: false },
    },
  });
}

/** Everything client-side the app needs: query cache, tooltips, toasts, page-view tracking. */
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delay={300}>
        {children}
        <Toaster position="bottom-right" />
        <Suspense fallback={null}>
          <PageViewTracker />
        </Suspense>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

/** Fires one page_view per client-side route (and on first load). Don't track page_view elsewhere. */
export function PageViewTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    const first = last.current === null;
    last.current = pathname;
    track("page_view", { path: pathname, ...(first && document.referrer ? { referrer: document.referrer } : {}) });
  }, [pathname]);
  return null;
}
