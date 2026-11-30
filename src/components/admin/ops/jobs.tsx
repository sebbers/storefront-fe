"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { DetailList } from "@/components/admin/detail-list";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { JsonView } from "@/components/admin/json-view";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { cn } from "@/lib/utils";

const STATUSES = ["queued", "running", "succeeded", "failed", "dead"] as const;
type Status = (typeof STATUSES)[number];

/** "45s", "12m", "3h 5m", "2d 4h". */
export function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function JobsAdmin() {
  const [status, setStatus] = useState<Status | "">("");
  const [kind, setKind] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const stats = useQuery({ queryKey: adminKeys.jobs.stats, queryFn: async () => unwrap(await api.GET("/api/v1/admin/jobs/stats")), refetchInterval: 30_000 });
  const { query, rows } = useAdminList(adminKeys.jobs.list({ status, kind }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/jobs", { params: { query: { status: orUndefined(status), kind: orUndefined(kind), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  const kinds = (stats.data?.by_kind ?? []).map((k) => ({ value: k.kind, label: k.kind }));

  return (
    <>
      <PageHeader title="Jobs" description="The background queue: receipts, renewals, webhook processing, reconciliation." />
      {stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} isRetrying={stats.isFetching} className="mb-6" />
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {STATUSES.map((s) => (
            <button key={s} type="button" onClick={() => setStatus(status === s ? "" : s)} aria-pressed={status === s} className="text-left">
              <StatCard
                label={s.charAt(0).toUpperCase() + s.slice(1)}
                value={stats.data ? formatCount(stats.data.by_status[s] ?? 0) : null}
                loading={stats.isPending}
                className={cn(status === s && "ring-2 ring-ring", s === "dead" && (stats.data?.by_status.dead ?? 0) > 0 && "ring-destructive/50")}
              />
            </button>
          ))}
          <StatCard
            label="Oldest queued"
            loading={stats.isPending}
            value={stats.data?.oldest_queued_age_seconds != null ? formatAge(stats.data.oldest_queued_age_seconds) : "—"}
            hint={stats.data?.oldest_queued_job_id ? `Job #${stats.data.oldest_queued_job_id}` : "Queue is empty"}
          />
        </div>
      )}
      {stats.data?.by_kind.length ? (
        <details className="mb-6 rounded-xl border p-3">
          <summary className="cursor-pointer text-sm font-medium">By kind</summary>
          <Table className="mt-2">
            <caption className="sr-only">Jobs by kind</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Kind</TableHead>
                {STATUSES.map((s) => (
                  <TableHead key={s} className="text-right capitalize">
                    {s}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.data.by_kind.map((k) => (
                <TableRow key={k.kind}>
                  <TableCell className="font-mono text-xs">{k.kind}</TableCell>
                  {STATUSES.map((s) => (
                    <TableCell key={s} className={cn("text-right tabular-nums", s === "dead" && (k.counts.dead ?? 0) > 0 && "font-semibold text-destructive")}>
                      {formatCount(k.counts[s] ?? 0)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </details>
      ) : null}
      <FilterBar>
        <FilterField label="Status" htmlFor="job-status">
          <NativeSelect id="job-status" value={status} onChange={(e) => setStatus(e.target.value as Status | "")} placeholder="All statuses" options={enumOptions(STATUSES)} />
        </FilterField>
        <FilterField label="Kind" htmlFor="job-kind">
          <NativeSelect id="job-kind" value={kind} onChange={(e) => setKind(e.target.value)} placeholder="All kinds" options={kinds} />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="jobs"
        caption="Jobs"
        head={
          <>
            <TableHead>Job</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Attempts</TableHead>
            <TableHead>Run at</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={<EmptyState icon={<ActivityIcon aria-hidden />} title={status || kind ? "No jobs match" : "No jobs yet"} />}
      >
        {rows.map((j) => (
          <TableRow key={j.id}>
            <TableCell className="max-w-96 whitespace-normal">
              <span className="font-mono text-sm font-medium">
                #{j.id} {j.kind}
              </span>
              {j.dedupe_key ? <p className="truncate font-mono text-xs text-muted-foreground">{j.dedupe_key}</p> : null}
              {j.last_error ? <p className="truncate text-xs text-destructive">{j.last_error}</p> : null}
            </TableCell>
            <TableCell>
              <StatusBadge status={j.status} />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {j.attempts} / {j.max_attempts}
            </TableCell>
            <TableCell>
              <DateTime value={j.run_at} format="datetime" />
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setOpenId(j.id)} aria-label={`View job ${j.id}`}>
                  View
                </Button>
                {j.status === "dead" ? <RetryJob job={j} /> : null}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
      <JobSheet id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function RetryJob({ job }: { job: Pick<Schema<"AdminJob">, "id" | "kind"> }) {
  const queryClient = useQueryClient();
  return (
    <ConfirmAction
      trigger="Retry"
      triggerLabel={`Retry job ${job.id}`}
      title={`Retry job #${job.id}?`}
      description={`Puts the dead ${job.kind} job back in the queue with fresh attempts. Jobs are idempotent, so a retry won't repeat work that already succeeded.`}
      confirmLabel="Retry job"
      pendingLabel="Retrying…"
      onConfirm={async () => {
        unwrap(await api.POST("/api/v1/admin/jobs/{job_id}/retry", { params: { path: { job_id: job.id } } }));
        await queryClient.invalidateQueries({ queryKey: adminKeys.jobs.all });
        toast.success(`Job #${job.id} queued again`);
      }}
    />
  );
}

function JobSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const job = useQuery({
    queryKey: adminKeys.jobs.detail(id ?? 0),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/jobs/{job_id}", { params: { path: { job_id: id! } } })),
    enabled: id !== null,
  });
  const j = job.data;
  return (
    <Sheet open={id !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="font-mono">{j ? `#${j.id} ${j.kind}` : "Job"}</SheetTitle>
          <SheetDescription>{j?.dedupe_key ?? (j ? "No dedupe key" : "Loading…")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4 pb-6">
          {job.isPending ? (
            <Skeleton className="h-64" />
          ) : job.isError ? (
            <ErrorState error={job.error} onRetry={() => job.refetch()} isRetrying={job.isFetching} />
          ) : j ? (
            <>
              <div className="flex items-center gap-3">
                <StatusBadge status={j.status} />
                {j.status === "dead" ? <RetryJob job={j} /> : null}
              </div>
              <DetailList
                items={[
                  { label: "Attempts", value: `${j.attempts} / ${j.max_attempts}` },
                  { label: "Run at", value: <DateTime value={j.run_at} format="datetime" /> },
                  { label: "Created", value: <DateTime value={j.created_at} format="datetime" /> },
                  { label: "Finished", value: <DateTime value={j.finished_at} format="datetime" fallback="—" /> },
                  { label: "Locked by", value: j.locked_by ?? "—" },
                  { label: "Locked until", value: <DateTime value={j.locked_until} format="datetime" fallback="—" /> },
                  { label: "Request id", value: j.request_id ? <code className="font-mono text-xs">{j.request_id}</code> : "—" },
                ]}
              />
              {j.last_error ? (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Last error</h3>
                  <pre className="max-h-64 overflow-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 font-mono text-xs whitespace-pre-wrap text-destructive">
                    {j.last_error}
                  </pre>
                </div>
              ) : null}
              <div>
                <h3 className="mb-1 text-sm font-semibold">Payload</h3>
                <JsonView value={j.payload} label="payload" />
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
