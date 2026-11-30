"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * False during server rendering and hydration, true afterwards. Client views that read the shared
 * cart query render their skeleton until then: the header's cart badge can fill that query before
 * a streamed Suspense boundary hydrates, and rendering the data at hydration time would not match
 * the server's skeleton (a hydration error).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
