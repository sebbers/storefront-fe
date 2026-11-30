"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FlaskConicalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { ExperimentActions } from "@/components/admin/experiments/experiment-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

const STATUSES = ["draft", "running", "stopped"] as const;
const KEY = /^[a-z0-9_-]{1,64}$/;

export function ExperimentsList() {
  const [status, setStatus] = useState<(typeof STATUSES)[number] | "">("");
  const { query, rows } = useAdminList(adminKeys.experiments.list({ status }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/experiments", { params: { query: { status: orUndefined(status), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  return (
    <>
      <PageHeader title="Experiments" description="A/B tests: variants, weights and results." actions={<NewExperimentDialog />} />
      <FilterBar>
        <FilterField label="Status" htmlFor="experiment-status">
          <NativeSelect
            id="experiment-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            placeholder="All statuses"
            options={enumOptions(STATUSES)}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="experiments"
        caption="Experiments"
        head={
          <>
            <TableHead>Experiment</TableHead>
            <TableHead>Variants</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Running</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={
          status ? (
            <EmptyState title={`No ${status} experiments`} />
          ) : (
            <EmptyState icon={<FlaskConicalIcon aria-hidden />} title="No experiments yet" description="Create one to test a change." />
          )
        }
      >
        {rows.map((e) => {
          const total = e.variants.reduce((sum, v) => sum + v.weight, 0) || 1;
          return (
            <TableRow key={e.id}>
              <TableCell className="max-w-72 whitespace-normal">
                <Link href={`/admin/experiments/${e.id}`} className="font-mono font-medium hover:underline">
                  {e.key}
                </Link>
                {e.description ? <p className="text-xs text-muted-foreground">{e.description}</p> : null}
              </TableCell>
              <TableCell className="whitespace-normal text-sm">
                {e.variants.map((v) => `${v.key}${v.key === e.control ? " (control)" : ""} ${Math.round((v.weight / total) * 100)}%`).join(" · ")}
              </TableCell>
              <TableCell>
                <StatusBadge status={e.status} />
              </TableCell>
              <TableCell className="text-sm">
                {e.started_at ? (
                  <>
                    <DateTime value={e.started_at} /> – <DateTime value={e.stopped_at} fallback="now" />
                  </>
                ) : (
                  <span className="text-muted-foreground">Not started</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Link href={`/admin/experiments/${e.id}`} className="inline-flex h-7 items-center rounded-md px-2.5 text-[0.8rem] font-medium hover:bg-muted">
                    Results
                  </Link>
                  <ExperimentActions experiment={e} />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </AdminTable>
    </>
  );
}

type VariantRow = { id: number; key: string; weight: string };
let nextRowId = 0;
const row = (key = "", weight = "50"): VariantRow => ({ id: ++nextRowId, key, weight });

/** Validation for the create form; returns per-field messages. */
export function validateExperimentDraft(key: string, variants: { key: string; weight: string }[]) {
  const errors: { key?: string; variants: { key?: string; weight?: string }[]; form?: string } = { variants: variants.map(() => ({})) };
  if (!KEY.test(key)) errors.key = "Lowercase letters, numbers, - and _ (up to 64)";
  const seen = new Set<string>();
  variants.forEach((v, i) => {
    if (!KEY.test(v.key)) errors.variants[i].key = "Lowercase letters, numbers, - and _";
    else if (seen.has(v.key)) errors.variants[i].key = "Each variant needs a different key";
    seen.add(v.key);
    if (!/^\d+$/.test(v.weight) || Number(v.weight) < 1 || Number(v.weight) > 10_000) errors.variants[i].weight = "1 to 10,000";
  });
  if (variants.length < 2) errors.form = "An experiment needs at least two variants";
  if (variants.length > 10) errors.form = "At most 10 variants";
  const ok = !errors.key && !errors.form && errors.variants.every((v) => !v.key && !v.weight);
  return { ok, errors };
}

function NewExperimentDialog() {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [variants, setVariants] = useState<VariantRow[]>(() => [row("control"), row("treatment")]);
  const [submitted, setSubmitted] = useState(false);
  const { ok, errors } = validateExperimentDraft(key, variants);
  const total = variants.reduce((s, v) => s + (Number(v.weight) || 0), 0) || 1;

  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST("/api/v1/admin/experiments", {
          body: { key, description, variants: variants.map((v) => ({ key: v.key, weight: Number(v.weight) })) },
        }),
      ),
    onSuccess: (exp) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.experiments.all });
      toast.success(`Created ${exp.key} as a draft`);
      setOpen(false);
      router.push(`/admin/experiments/${exp.id}`);
    },
  });
  const apiError = create.error ? asApiError(create.error) : null;
  const show = (msg?: string) => (submitted ? msg : undefined);
  const keyError = show(errors.key) ?? (apiError?.field === "key" ? apiError.message : undefined);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon aria-hidden /> New experiment
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New experiment</DialogTitle>
          <DialogDescription>It starts as a draft. The first variant is the control; weights set the traffic split.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            if (ok) create.mutate();
          }}
        >
          {apiError && apiError.field !== "key" ? (
            <Alert variant="destructive">
              <AlertDescription className="text-destructive">{apiError.message}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-key`}>Key</Label>
            <Input
              id={`${id}-key`}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="pricing-page-2026"
              className="font-mono"
              autoComplete="off"
              aria-invalid={keyError ? true : undefined}
              aria-describedby={`${id}-key-msg`}
            />
            <p id={`${id}-key-msg`} className={keyError ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
              {keyError ?? "The frontend asks for a variant by this key."}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-desc`}>Description</Label>
            <Textarea id={`${id}-desc`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Variants</legend>
            {variants.map((v, i) => (
              <div key={v.id} className="grid grid-cols-[1fr_6rem_auto] items-start gap-2">
                <div>
                  <Label htmlFor={`${id}-v${v.id}-key`} className="sr-only">
                    Variant {i + 1} key
                  </Label>
                  <Input
                    id={`${id}-v${v.id}-key`}
                    value={v.key}
                    className="font-mono"
                    onChange={(e) => setVariants((vs) => vs.map((x) => (x.id === v.id ? { ...x, key: e.target.value } : x)))}
                    aria-invalid={show(errors.variants[i]?.key) ? true : undefined}
                    aria-describedby={`${id}-v${v.id}-msg`}
                    autoComplete="off"
                  />
                  <p id={`${id}-v${v.id}-msg`} className="text-xs text-muted-foreground">
                    {show(errors.variants[i]?.key) ? (
                      <span className="text-destructive">{errors.variants[i].key}</span>
                    ) : i === 0 ? (
                      "Control"
                    ) : null}
                  </p>
                </div>
                <div>
                  <Label htmlFor={`${id}-v${v.id}-w`} className="sr-only">
                    Variant {i + 1} weight
                  </Label>
                  <Input
                    id={`${id}-v${v.id}-w`}
                    inputMode="numeric"
                    value={v.weight}
                    onChange={(e) => setVariants((vs) => vs.map((x) => (x.id === v.id ? { ...x, weight: e.target.value } : x)))}
                    aria-invalid={show(errors.variants[i]?.weight) ? true : undefined}
                    aria-describedby={`${id}-v${v.id}-wmsg`}
                  />
                  <p id={`${id}-v${v.id}-wmsg`} className="text-xs text-muted-foreground">
                    {show(errors.variants[i]?.weight) ? (
                      <span className="text-destructive">{errors.variants[i].weight}</span>
                    ) : (
                      `${Math.round(((Number(v.weight) || 0) / total) * 100)}% of traffic`
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={variants.length <= 2}
                  aria-label={`Remove variant ${i + 1}`}
                  onClick={() => setVariants((vs) => vs.filter((x) => x.id !== v.id))}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            ))}
            {submitted && errors.form ? <p className="text-sm text-destructive">{errors.form}</p> : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={variants.length >= 10}
              onClick={() => setVariants((vs) => [...vs, row(`variant-${vs.length}`)])}
            >
              <PlusIcon aria-hidden /> Add variant
            </Button>
          </fieldset>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create draft"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
