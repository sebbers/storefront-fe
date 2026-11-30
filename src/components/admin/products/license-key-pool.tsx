"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, UploadIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/admin/section";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { errorMessage, unwrap } from "@/lib/errors";

type Product = Schema<"AdminProductOut">;
type LoadResult = Schema<"LicenseKeyLoadResult">;

/** Keys from pasted text: one per line, blank lines and surrounding spaces dropped. */
export function parsePastedKeys(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function LicenseKeyPool({ product }: { product: Product }) {
  const id = useId();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LoadResult | null>(null);

  const stats = useQuery({
    queryKey: adminKeys.products.keyStats(product.id),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/products/{product_id}/license-keys/stats", { params: { path: { product_id: product.id } } })),
  });

  const load = useMutation({
    mutationFn: async (input: { keys: string[] } | { csv: string }) =>
      "keys" in input
        ? unwrap(
            await api.POST("/api/v1/admin/products/{product_id}/license-keys", {
              params: { path: { product_id: product.id } },
              body: { keys: input.keys },
            }),
          )
        : unwrap(
            await api.POST("/api/v1/admin/products/{product_id}/license-keys", {
              params: { path: { product_id: product.id } },
              // The API parses the CSV (first column; a "key" header row is skipped).
              body: input.csv as unknown as { keys: string[] },
              bodySerializer: (body) => body as unknown as string,
              headers: { "Content-Type": "text/csv" },
            }),
          ),
    onMutate: () => {
      setError(null);
      setResult(null);
    },
    onSuccess: (res) => {
      setResult(res);
      setText("");
      if (fileRef.current) fileRef.current.value = "";
      void queryClient.invalidateQueries({ queryKey: adminKeys.products.keyStats(product.id) });
      toast.success(`Added ${formatCount(res.inserted)} ${res.inserted === 1 ? "key" : "keys"}`);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const pasted = parsePastedKeys(text);

  async function uploadFile(file: File) {
    load.mutate({ csv: await file.text() });
  }

  return (
    <Section
      title="License key pool"
      description={
        product.delivers_license_key
          ? "Each paid order line takes the next free key."
          : "This product doesn't deliver license keys. Turn it on under Details to use the pool."
      }
    >
      <div className="flex flex-col gap-5">
        {stats.isPending ? (
          <Skeleton className="h-16" />
        ) : stats.isError ? (
          <ErrorState error={stats.error} onRetry={() => stats.refetch()} isRetrying={stats.isFetching} />
        ) : (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["Free", stats.data.free],
                ["Assigned", stats.data.assigned],
                ["Revoked", stats.data.revoked],
                ["Total", stats.data.total],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatCount(value)}</dd>
              </div>
            ))}
          </dl>
        )}
        {stats.data && product.delivers_license_key && stats.data.free === 0 ? (
          <Alert variant="warning">
            <CircleAlertIcon aria-hidden />
            <AlertDescription>The pool is empty: new orders are paid but wait for a key. Load more keys.</AlertDescription>
          </Alert>
        ) : null}

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pasted.length) {
              setError("Paste at least one key");
              return;
            }
            load.mutate({ keys: pasted });
          }}
        >
          <Label htmlFor={`${id}-keys`}>Paste keys</Label>
          <Textarea
            id={`${id}-keys`}
            rows={5}
            className="font-mono text-xs"
            placeholder={"AAAA-BBBB-CCCC\nDDDD-EEEE-FFFF"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          />
          <p id={`${id}-help`} className="text-xs text-muted-foreground">
            One key per line, up to 10,000 at a time. Keys already in the pool are skipped.
          </p>
          {error ? (
            <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={load.isPending || !pasted.length}>
              {load.isPending ? "Loading…" : `Add ${pasted.length ? formatCount(pasted.length) : ""} ${pasted.length === 1 ? "key" : "keys"}`}
            </Button>
            <span className="text-sm text-muted-foreground">or</span>
            <input
              ref={fileRef}
              id={`${id}-file`}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="sr-only"
              tabIndex={-1}
              aria-label="CSV file of license keys"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadFile(file);
              }}
            />
            <Button type="button" variant="outline" disabled={load.isPending} onClick={() => fileRef.current?.click()}>
              <UploadIcon aria-hidden /> Upload CSV
            </Button>
          </div>
        </form>
        {result ? (
          <p role="status" className="text-sm">
            Received {formatCount(result.received)}, added {formatCount(result.inserted)}
            {result.duplicates ? `, skipped ${formatCount(result.duplicates)} already in the pool` : ""}.
          </p>
        ) : null}
      </div>
    </Section>
  );
}
