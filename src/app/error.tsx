"use client";

import { useEffect } from "react";

import { ErrorState } from "@/components/ui/error-state";

/** Fallback for an unexpected error while rendering a page (below the root layout). */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <ErrorState
        title="This page didn't load"
        description="Something went wrong on our side. Try again, and if it keeps happening, come back in a few minutes."
        onRetry={retry}
      />
    </div>
  );
}
