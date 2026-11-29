"use client";

import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { asApiError } from "@/lib/errors";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  /** The thrown value (an ApiError from unwrap(), or anything). Its message is shown. */
  error?: unknown;
  title?: string;
  /** Overrides the message taken from `error`. */
  description?: React.ReactNode;
  /** Shows a "Try again" button (e.g. query.refetch, or error.tsx's reset). */
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
};

/**
 * What a page or section shows when loading failed. Pass the error from a query and its refetch:
 *   if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
 * Shows the API's message and, when the API sent one, the request id for support.
 */
export function ErrorState({
  error,
  title = "Something went wrong",
  description,
  onRetry,
  isRetrying = false,
  className,
}: ErrorStateProps) {
  const apiError = error !== undefined ? asApiError(error) : null;
  const message = description ?? apiError?.message ?? "We couldn't load this. Try again in a moment.";
  return (
    <div
      role="alert"
      data-slot="error-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlertIcon className="size-5" aria-hidden />
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{message}</p>
        {apiError?.requestId ? (
          <p className="text-xs text-muted-foreground">
            Reference: <code className="font-mono">{apiError.requestId}</code>
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry} disabled={isRetrying} className="mt-2">
          <RotateCwIcon className={cn(isRetrying && "animate-spin")} aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  );
}
