"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2Icon, ChevronDownIcon, TriangleAlertIcon } from "lucide-react";
import { Fragment, useId, useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { NativeSelect } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { localInputToIso } from "@/lib/admin/datetime-local";
import { addDays } from "@/lib/admin/date-range";
import { useToday } from "@/lib/admin/today";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { cn } from "@/lib/utils";

export function LedgerAdmin() {
  const [tab, setTab] = useState<string | number | null>("accounts");
  return (
    <>
      <PageHeader
        title="Ledger"
        description="Double-entry bookkeeping for every payment and refund, and the daily reconciliation against the payment provider."
        actions={<BackfillButton />}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
          <TabsTrigger value="trial-balance">Trial balance</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="reconciliation">Reconciliation</TabsTrigger>
        </TabsList>
        <TabsContent value="accounts" className="pt-4">
          <Accounts />
        </TabsContent>
        <TabsContent value="trial-balance" className="pt-4">
          <TrialBalance />
        </TabsContent>
        <TabsContent value="transactions" className="pt-4">
          <Transactions />
        </TabsContent>
        <TabsContent value="reconciliation" className="pt-4">
          <Reconciliations />
        </TabsContent>
      </Tabs>
    </>
  );
}

function BackfillButton() {
  const queryClient = useQueryClient();
  return (
    <ConfirmAction
      trigger="Backfill postings"
      title="Post missing ledger entries?"
      description="Finds succeeded payments and refunds that have no ledger transaction yet and posts them. Safe to run more than once: nothing is posted twice."
      confirmLabel="Run backfill"
      pendingLabel="Posting…"
      onConfirm={async () => {
        const r = unwrap(await api.POST("/api/v1/admin/ledger/backfill"));
        await queryClient.invalidateQueries({ queryKey: adminKeys.ledger.all });
        const posted = r.payments_posted + r.refunds_posted;
        if (r.failed.length) toast.error(`Posted ${posted}; ${r.failed.length} failed (${r.failed[0].source_type} ${r.failed[0].source_id}: ${r.failed[0].error})`);
        else toast.success(posted ? `Posted ${r.payments_posted} payments and ${r.refunds_posted} refunds` : "Nothing to backfill: the ledger is complete");
      }}
    />
  );
}

const TYPE_ORDER = ["asset", "liability", "equity", "revenue", "expense"];

function Accounts() {
  const accounts = useQuery({ queryKey: adminKeys.ledger.accounts, queryFn: async () => unwrap(await api.GET("/api/v1/admin/ledger/accounts")) });
  if (accounts.isPending) return <Skeleton className="h-64" />;
  if (accounts.isError) return <ErrorState error={accounts.error} onRetry={() => accounts.refetch()} isRetrying={accounts.isFetching} />;
  if (!accounts.data.length) return <EmptyState title="No accounts" description="The chart of accounts is created by the API's migrations." />;
  const sorted = [...accounts.data].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.code.localeCompare(b.code));
  return (
    <div className="rounded-xl border">
      <Table>
        <caption className="sr-only">Ledger accounts</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Account</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Debits</TableHead>
            <TableHead className="text-right">Credits</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((a) => (
            <TableRow key={a.id}>
              <TableCell>
                <span className="font-mono text-xs text-muted-foreground">{a.code}</span> <span className="font-medium">{a.name}</span>
              </TableCell>
              <TableCell className="capitalize">
                {a.type}
                <span className="text-xs text-muted-foreground">
                  {" "}
                  · normal {a.normal_side}
                  {a.contra ? " · contra" : ""}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <Money cents={a.debits_cents} currency={a.currency} />
              </TableCell>
              <TableCell className="text-right">
                <Money cents={a.credits_cents} currency={a.currency} />
              </TableCell>
              <TableCell className="text-right font-medium">
                <Money cents={a.normal_balance_cents} currency={a.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground">Balances are shown on each account&apos;s normal side.</p>
    </div>
  );
}

function TrialBalance() {
  const id = useId();
  const [asOfInput, setAsOfInput] = useState("");
  const asOf = localInputToIso(asOfInput);
  const tb = useQuery({
    queryKey: adminKeys.ledger.trialBalance(asOf),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/ledger/trial-balance", { params: { query: { as_of: asOf ?? undefined } } })),
    placeholderData: (prev) => prev,
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          As of (your local time; empty = now)
        </Label>
        <Input id={id} type="datetime-local" value={asOfInput} onChange={(e) => setAsOfInput(e.target.value)} className="w-60" />
      </div>
      {tb.isPending ? (
        <Skeleton className="h-64" />
      ) : tb.isError && !tb.data ? (
        <ErrorState error={tb.error} onRetry={() => tb.refetch()} isRetrying={tb.isFetching} />
      ) : (
        <>
          {tb.data.balanced ? (
            <Alert variant="success">
              <CheckCircle2Icon aria-hidden />
              <AlertDescription>
                Balanced as of <DateTime value={tb.data.as_of} format="datetime" />: debits equal credits.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert variant="destructive" role="alert">
              <TriangleAlertIcon aria-hidden />
              <AlertTitle>Out of balance</AlertTitle>
              <AlertDescription className="text-destructive">
                Debits and credits differ by{" "}
                <Money cents={Math.abs(tb.data.total_debits_cents - tb.data.total_credits_cents)} currency={tb.data.currency} />.
              </AlertDescription>
            </Alert>
          )}
          <div className="rounded-xl border" aria-busy={tb.isFetching || undefined}>
            <Table>
              <caption className="sr-only">Trial balance</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Debit</TableHead>
                  <TableHead className="text-right">Credit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tb.data.lines.map((l) => (
                  <TableRow key={l.code}>
                    <TableCell>
                      <span className="font-mono text-xs text-muted-foreground">{l.code}</span> {l.name}
                    </TableCell>
                    <TableCell className="capitalize">{l.type}</TableCell>
                    <TableCell className="text-right">{l.debit_cents ? <Money cents={l.debit_cents} currency={tb.data.currency} /> : ""}</TableCell>
                    <TableCell className="text-right">{l.credit_cents ? <Money cents={l.credit_cents} currency={tb.data.currency} /> : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2} className="font-semibold">
                    Total
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    <Money cents={tb.data.total_debits_cents} currency={tb.data.currency} />
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    <Money cents={tb.data.total_credits_cents} currency={tb.data.currency} />
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function Transactions() {
  const [sourceType, setSourceType] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());
  const st = useDebouncedValue(sourceType.trim());
  const { query, rows } = useAdminList(adminKeys.ledger.transactions({ st }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/ledger/transactions", { params: { query: { source_type: orUndefined(st), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  const toggle = (id: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <>
      <FilterBar>
        <FilterField label="Source" htmlFor="txn-source">
          <NativeSelect
            id="txn-source"
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            placeholder="All sources"
            options={[
              { value: "payment", label: "Payments" },
              { value: "refund", label: "Refunds" },
            ]}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={4}
        noun="transactions"
        caption="Ledger transactions"
        head={
          <>
            <TableHead>Transaction</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Occurred</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </>
        }
        empty={<EmptyState title="No transactions" description="Payments and refunds post here when they succeed." />}
      >
        {rows.map((t) => {
          const debit = t.entries.filter((e) => e.side === "debit").reduce((s, e) => s + e.amount_cents, 0);
          const expanded = open.has(t.id);
          return (
            <Fragment key={t.id}>
              <TableRow>
                <TableCell className="whitespace-normal">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-left font-medium hover:underline"
                    aria-expanded={expanded}
                    onClick={() => toggle(t.id)}
                  >
                    <ChevronDownIcon className={cn("size-4 transition-transform", !expanded && "-rotate-90")} aria-hidden />
                    #{t.id} {t.description}
                  </button>
                </TableCell>
                <TableCell className="capitalize">
                  {t.source_type} #{t.source_id}
                </TableCell>
                <TableCell>
                  <DateTime value={t.occurred_at} format="datetime" />
                </TableCell>
                <TableCell className="text-right">
                  <Money cents={debit} currency={t.entries[0]?.currency ?? "USD"} />
                </TableCell>
              </TableRow>
              {expanded ? (
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableCell colSpan={4} className="p-0">
                    <ul className="flex flex-col gap-1 px-10 py-2 text-sm">
                      {t.entries.map((e) => (
                        <li key={e.id} className="grid grid-cols-[1fr_6rem_6rem] gap-2">
                          <span className={cn(e.side === "credit" && "pl-6")}>
                            <span className="font-mono text-xs text-muted-foreground">{e.account_code}</span> {e.account_name}
                          </span>
                          <span className="text-right">{e.side === "debit" ? <Money cents={e.amount_cents} currency={e.currency} /> : ""}</span>
                          <span className="text-right">{e.side === "credit" ? <Money cents={e.amount_cents} currency={e.currency} /> : ""}</span>
                        </li>
                      ))}
                    </ul>
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          );
        })}
      </AdminTable>
    </>
  );
}

function Reconciliations() {
  const id = useId();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"" | "balanced" | "mismatched">("");
  const today = useToday();
  const [runDateInput, setRunDate] = useState<string | null>(null);
  // Defaults to yesterday (UTC), the last full day; read in the browser only.
  const runDate = runDateInput ?? (today ? addDays(today, -1) : "");
  const { query, rows } = useAdminList(adminKeys.ledger.reconciliations({ status }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/ledger/reconciliations", { params: { query: { status: orUndefined(status), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  return (
    <>
      <FilterBar>
        <FilterField label="Status" htmlFor="recon-status">
          <NativeSelect
            id="recon-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            placeholder="All runs"
            options={[
              { value: "balanced", label: "Balanced" },
              { value: "mismatched", label: "Mismatched" },
            ]}
          />
        </FilterField>
        <div className="ml-auto flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id} className="text-xs text-muted-foreground">
              Day to reconcile (UTC)
            </Label>
            <Input id={id} type="date" value={runDate} onChange={(e) => setRunDate(e.target.value)} className="w-40" />
          </div>
          <ConfirmAction
            trigger="Run now"
            triggerVariant="default"
            triggerSize="default"
            disabled={!runDate}
            title={`Reconcile ${runDate}?`}
            description="Compares the provider's payments and refunds for that day with the ledger's cash postings and records a run with any mismatches."
            confirmLabel="Run reconciliation"
            pendingLabel="Reconciling…"
            onConfirm={async () => {
              const run = unwrap(await api.POST("/api/v1/admin/ledger/reconciliations/run", { body: { date: runDate } }));
              await queryClient.invalidateQueries({ queryKey: adminKeys.ledger.all });
              if (run.status === "balanced") toast.success(`${run.run_date} is balanced`);
              else toast.error(`${run.run_date}: ${run.summary.mismatches.length} mismatches`);
            }}
          />
        </div>
      </FilterBar>
      <div className="flex flex-col gap-3">
        {query.isPending ? (
          <Skeleton className="h-40" />
        ) : query.isError && !rows.length ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} isRetrying={query.isFetching} />
        ) : rows.length === 0 ? (
          <EmptyState title="No reconciliation runs" description="Runs are recorded daily by the worker, or with Run now." />
        ) : (
          rows.map((run) => <ReconciliationRun key={run.id} run={run} />)
        )}
        {query.hasNextPage ? (
          <Button variant="outline" className="self-center" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>
    </>
  );
}

function ReconciliationRun({ run }: { run: Schema<"ReconciliationRunOut"> }) {
  const s = run.summary;
  const [open, setOpen] = useState(false);
  return (
    <details className="rounded-xl border p-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-3 [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon className={cn("size-4 transition-transform", !open && "-rotate-90")} aria-hidden />
        <span className="font-medium">
          <DateTime value={run.run_date} />
        </span>
        <StatusBadge status={run.status} />
        <span className="text-sm text-muted-foreground">
          {formatCount(s.counts.payments)} payments · {formatCount(s.counts.refunds)} refunds · {formatCount(s.counts.postings)} postings
          {s.mismatches.length ? ` · ${s.mismatches.length} mismatches` : ""}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          Ran <DateTime value={s.ran_at} format="datetime" />
        </span>
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <Table>
          <caption className="sr-only">Cash by provider</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead className="text-right">Payments</TableHead>
              <TableHead className="text-right">Refunds</TableHead>
              <TableHead className="text-right">Expected</TableHead>
              <TableHead className="text-right">Ledger</TableHead>
              <TableHead className="text-right">Difference</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {s.providers.map((p) => (
              <TableRow key={p.provider}>
                <TableCell className="capitalize">{p.provider}</TableCell>
                <TableCell className="text-right"><Money cents={p.payments_cents} currency="USD" /></TableCell>
                <TableCell className="text-right"><Money cents={-p.refunds_cents} currency="USD" /></TableCell>
                <TableCell className="text-right"><Money cents={p.expected_cents} currency="USD" /></TableCell>
                <TableCell className="text-right"><Money cents={p.ledger_cents} currency="USD" /></TableCell>
                <TableCell className={cn("text-right font-medium", p.difference_cents !== 0 && "text-destructive")}>
                  <Money cents={p.difference_cents} currency="USD" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {s.mismatches.length ? (
          <ul className="flex flex-col gap-2" aria-label="Mismatches">
            {s.mismatches.map((m, i) => (
              <li key={i} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <p className="font-medium">
                  {m.kind.replace(/_/g, " ")}
                  {m.source_type ? ` · ${m.source_type} #${m.source_id}` : ""}
                  {m.transaction_id ? ` · transaction #${m.transaction_id}` : ""}
                </p>
                <p className="text-muted-foreground">{m.message}</p>
                {m.expected_cents !== null && m.expected_cents !== undefined && m.actual_cents !== null && m.actual_cents !== undefined ? (
                  <p className="text-xs">
                    Expected <Money cents={m.expected_cents} currency="USD" />, found <Money cents={m.actual_cents} currency="USD" />
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No mismatches.</p>
        )}
      </div>
    </details>
  );
}
