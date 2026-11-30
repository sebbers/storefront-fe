"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DownloadIcon, PlusIcon, TicketIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect } from "@/components/admin/native-select";
import { PriceSelect, ProductSelect } from "@/components/admin/product-picker";
import { StatusBadge } from "@/components/admin/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, downloadFile, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { asApiError, errorMessage, toApiError, unwrap } from "@/lib/errors";

type Batch = Schema<"RedeemBatchOut">;

/** Download a batch as CSV (GET /admin/redeem-codes/export). */
export async function exportBatch(batch: string): Promise<void> {
  const result = await api.GET("/api/v1/admin/redeem-codes/export", { params: { query: { batch } }, parseAs: "text" });
  if (result.error !== undefined || !result.response.ok) throw toApiError(result.error, result.response);
  const safe = batch.replace(/[^A-Za-z0-9_-]+/g, "-") || "codes";
  downloadFile(`redeem-codes-${safe}.csv`, result.data ?? "");
}

export function RedeemCodes() {
  const [batchFilter, setBatchFilter] = useState("");
  const [redeemed, setRedeemed] = useState<"" | "true" | "false">("");
  const [exporting, setExporting] = useState(false);
  const batch = useDebouncedValue(batchFilter.trim());
  const { query, rows } = useAdminList(adminKeys.redeemCodes.list({ batch, redeemed }), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/redeem-codes", {
        params: {
          query: { batch: orUndefined(batch), redeemed: redeemed === "" ? undefined : redeemed === "true", after, limit: ADMIN_PAGE_SIZE },
        },
      }),
    ),
  );

  return (
    <>
      <PageHeader
        title="Redeem codes"
        description="Single-use codes for resellers and giveaways. Each one grants a price for free."
        actions={<GenerateBatchDialog onGenerated={(b) => setBatchFilter(b.batch)} />}
      />
      <FilterBar>
        <FilterField label="Batch" htmlFor="code-batch" className="w-full sm:w-64">
          <Input id="code-batch" placeholder="Exact batch label" value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} autoComplete="off" />
        </FilterField>
        <FilterField label="Status" htmlFor="code-redeemed">
          <NativeSelect
            id="code-redeemed"
            value={redeemed}
            onChange={(e) => setRedeemed(e.target.value as typeof redeemed)}
            placeholder="All"
            options={[
              { value: "false", label: "Available" },
              { value: "true", label: "Redeemed" },
            ]}
          />
        </FilterField>
        <Button
          variant="outline"
          disabled={!batch || exporting}
          title={batch ? undefined : "Enter a batch label to export it"}
          onClick={async () => {
            setExporting(true);
            try {
              await exportBatch(batch);
            } catch (error) {
              toast.error(errorMessage(error));
            } finally {
              setExporting(false);
            }
          }}
        >
          <DownloadIcon aria-hidden /> {exporting ? "Exporting…" : "Export batch CSV"}
        </Button>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="codes"
        caption="Redeem codes"
        head={
          <>
            <TableHead>Code</TableHead>
            <TableHead>Batch</TableHead>
            <TableHead>Grants</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
          </>
        }
        empty={
          batch || redeemed ? (
            <EmptyState title="No codes match" description="Batch labels must match exactly." />
          ) : (
            <EmptyState icon={<TicketIcon aria-hidden />} title="No codes yet" description="Generate a batch to hand out." />
          )
        }
      >
        {rows.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <span className="inline-flex items-center gap-1">
                <code className="font-mono text-sm">{c.code}</code>
                <CopyButton value={c.code} label={`Copy ${c.code}`} />
              </span>
            </TableCell>
            <TableCell>
              <button type="button" className="hover:underline" onClick={() => setBatchFilter(c.batch)}>
                {c.batch}
              </button>
            </TableCell>
            <TableCell>
              <Link href={`/admin/products/${c.product_id}`} className="hover:underline">
                {c.product_name}
              </Link>
            </TableCell>
            <TableCell>
              <StatusBadge status={c.redeemed ? "redeemed" : "available"} />
              {c.redeemed ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.redeemed_by_email ? (
                    <Link href={`/admin/customers/${c.redeemed_by}`} className="hover:underline">
                      {c.redeemed_by_email}
                    </Link>
                  ) : null}{" "}
                  <DateTime value={c.redeemed_at} />
                  {c.order_number ? ` · ${c.order_number}` : ""}
                </p>
              ) : null}
            </TableCell>
            <TableCell>
              <DateTime value={c.created_at} />
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
    </>
  );
}

function GenerateBatchDialog({ onGenerated }: { onGenerated: (batch: Batch) => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState<number | null>(null);
  const [priceId, setPriceId] = useState<number | null>(null);
  const [count, setCount] = useState("100");
  const [label, setLabel] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<Batch | null>(null);

  const countError = /^\d+$/.test(count) && Number(count) >= 1 && Number(count) <= 10_000 ? null : "Enter a number from 1 to 10,000";
  const labelError = label.trim() ? (label.trim().length > 100 ? "At most 100 characters" : null) : "Enter a batch label";

  const generate = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/api/v1/admin/redeem-codes/batches", { body: { price_id: priceId!, count: Number(count), batch: label.trim() } })),
    onSuccess: (batch) => {
      setResult(batch);
      void queryClient.invalidateQueries({ queryKey: adminKeys.redeemCodes.all });
      onGenerated(batch);
      toast.success(`Generated ${formatCount(batch.count)} codes`);
    },
  });
  const apiError = generate.error ? asApiError(generate.error) : null;

  function reset() {
    setProductId(null);
    setPriceId(null);
    setCount("100");
    setLabel("");
    setSubmitted(false);
    setResult(null);
    generate.reset();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button />}>
        <PlusIcon aria-hidden /> Generate batch
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{result ? `Batch “${result.batch}”` : "Generate a batch of codes"}</DialogTitle>
          <DialogDescription>
            {result
              ? `${formatCount(result.count)} codes for ${result.product_name}. Download them now or export the batch later.`
              : "Each code can be redeemed once, for the chosen price, at no charge."}
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="flex flex-col gap-3">
            <pre tabIndex={0} aria-label="Generated codes" className="max-h-60 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs">
              {result.codes.join("\n")}
            </pre>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => downloadFile(`redeem-codes-${result.batch.replace(/[^A-Za-z0-9_-]+/g, "-")}.csv`, `code\n${result.codes.join("\n")}\n`)}>
                <DownloadIcon aria-hidden /> Download CSV
              </Button>
              <CopyButton value={result.codes.join("\n")} label="Copy all" showLabel variant="outline" size="default" />
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
              if (productId === null || priceId === null || countError || labelError) return;
              generate.mutate();
            }}
          >
            {apiError && !["count", "batch", "price_id"].includes(apiError.field ?? "") ? (
              <Alert variant="destructive">
                <AlertDescription className="text-destructive">{apiError.message}</AlertDescription>
              </Alert>
            ) : null}
            <ProductSelect
              value={productId}
              onChange={(v) => {
                setProductId(v);
                setPriceId(null);
              }}
              error={submitted && productId === null ? "Choose a product" : null}
            />
            <PriceSelect
              productId={productId}
              value={priceId}
              onChange={setPriceId}
              error={submitted && priceId === null ? "Choose a price" : apiError?.field === "price_id" ? apiError.message : null}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-count`}>Number of codes</Label>
                <Input
                  id={`${id}-count`}
                  inputMode="numeric"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  aria-invalid={(submitted && countError) || apiError?.field === "count" ? true : undefined}
                  aria-describedby={`${id}-count-error`}
                />
                <p id={`${id}-count-error`} role={submitted && countError ? "alert" : undefined} className="text-sm text-destructive">
                  {submitted && countError ? countError : apiError?.field === "count" ? apiError.message : ""}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`${id}-label`}>Batch label</Label>
                <Input
                  id={`${id}-label`}
                  placeholder="reseller-acme-2026-q4"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  aria-invalid={(submitted && labelError) || apiError?.field === "batch" ? true : undefined}
                  aria-describedby={`${id}-label-error`}
                  autoComplete="off"
                />
                <p id={`${id}-label-error`} role={submitted && labelError ? "alert" : undefined} className="text-sm text-destructive">
                  {submitted && labelError ? labelError : apiError?.field === "batch" ? apiError.message : ""}
                </p>
              </div>
            </div>
            <Button type="submit" disabled={generate.isPending}>
              {generate.isPending ? "Generating…" : "Generate codes"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
