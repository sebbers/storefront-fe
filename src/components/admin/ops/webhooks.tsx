"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WebhookIcon } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";

const STATUSES = ["pending", "processed", "failed"] as const;

export function WebhooksList() {
  const [type, setType] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number] | "">("");
  const [provider, setProvider] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const t = useDebouncedValue(type.trim());
  const { query, rows } = useAdminList(adminKeys.webhooks.list({ t, status, provider }), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/webhook-events", {
        params: { query: { type: orUndefined(t), status: orUndefined(status), provider: orUndefined(provider), after, limit: ADMIN_PAGE_SIZE } },
      }),
    ),
  );
  return (
    <>
      <PageHeader title="Webhooks" description="Events received from payment providers, how processing went, and replays." />
      <FilterBar>
        <FilterField label="Type" htmlFor="wh-type" className="w-full sm:w-64">
          <Input id="wh-type" type="search" placeholder="payment_intent.succeeded" value={type} onChange={(e) => setType(e.target.value)} autoComplete="off" />
        </FilterField>
        <FilterField label="Status" htmlFor="wh-status">
          <NativeSelect id="wh-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} placeholder="All statuses" options={enumOptions(STATUSES)} />
        </FilterField>
        <FilterField label="Provider" htmlFor="wh-provider">
          <NativeSelect
            id="wh-provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            placeholder="All providers"
            options={[
              { value: "stripe", label: "Stripe" },
              { value: "paypal", label: "PayPal" },
              { value: "fake", label: "Fake (dev)" },
            ]}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={5}
        noun="events"
        caption="Webhook events"
        head={
          <>
            <TableHead>Event</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Attempts</TableHead>
            <TableHead>Received</TableHead>
            <TableHead className="text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </>
        }
        empty={
          <EmptyState icon={<WebhookIcon aria-hidden />} title={t || status || provider ? "No events match" : "No webhook events yet"} />
        }
      >
        {rows.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="max-w-96 whitespace-normal">
              <span className="font-mono text-sm font-medium">{e.type}</span>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {e.provider} · {e.event_id}
                {e.object_id ? ` · ${e.object_id}` : ""}
              </p>
              {e.last_error ? <p className="truncate text-xs text-destructive">{e.last_error}</p> : null}
            </TableCell>
            <TableCell>
              <StatusBadge status={e.status} />
            </TableCell>
            <TableCell className="text-right tabular-nums">{e.attempts}</TableCell>
            <TableCell>
              <DateTime value={e.received_at} format="datetime" />
            </TableCell>
            <TableCell className="text-right">
              <Button variant="outline" size="sm" onClick={() => setOpenId(e.id)} aria-label={`View event ${e.event_id}`}>
                View
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
      <WebhookSheet id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function WebhookSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const event = useQuery({
    queryKey: adminKeys.webhooks.detail(id ?? 0),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/webhook-events/{event_id}", { params: { path: { event_id: id! } } })),
    enabled: id !== null,
  });
  const e = event.data;
  return (
    <Sheet open={id !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="font-mono">{e?.type ?? "Webhook event"}</SheetTitle>
          <SheetDescription>{e ? `${e.provider} · ${e.event_id}` : "Loading…"}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4 pb-6">
          {event.isPending ? (
            <Skeleton className="h-64" />
          ) : event.isError ? (
            <ErrorState error={event.error} onRetry={() => event.refetch()} isRetrying={event.isFetching} />
          ) : e ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge status={e.status} />
                <ConfirmAction
                  trigger="Replay"
                  triggerLabel={`Replay event ${e.event_id}`}
                  title="Replay this event?"
                  description="Queues the event for processing again. Handlers check the current state, so a replay never applies a change twice."
                  confirmLabel="Replay event"
                  pendingLabel="Queuing…"
                  onConfirm={async () => {
                    const r = unwrap(await api.POST("/api/v1/admin/webhook-events/{event_id}/replay", { params: { path: { event_id: e.id } } }));
                    await queryClient.invalidateQueries({ queryKey: adminKeys.webhooks.all });
                    void queryClient.invalidateQueries({ queryKey: adminKeys.jobs.all });
                    toast.success(`Replay #${r.replay} queued as job ${r.job_id}`);
                  }}
                />
              </div>
              <DetailList
                items={[
                  { label: "Received", value: <DateTime value={e.received_at} format="datetime" /> },
                  { label: "Processed", value: <DateTime value={e.processed_at} format="datetime" fallback="Not yet" /> },
                  { label: "Attempts", value: e.attempts },
                  { label: "Replays", value: e.replays },
                  { label: "Object", value: e.object_id ? <code className="font-mono text-xs">{e.object_id}</code> : "—" },
                ]}
              />
              {e.last_error ? (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Last error</h3>
                  <pre className="overflow-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 font-mono text-xs whitespace-pre-wrap text-destructive">
                    {e.last_error}
                  </pre>
                </div>
              ) : null}
              <div>
                <h3 className="mb-1 text-sm font-semibold">Payload</h3>
                <JsonView value={e.payload} label="payload" />
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
