"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileTextIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";

import { AdminTable } from "@/components/admin/admin-table";
import { BackLink } from "@/components/admin/back-link";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { DetailList } from "@/components/admin/detail-list";
import { DetailPageSkeleton } from "@/components/admin/detail-skeleton";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { BillingNav } from "@/components/admin/meters/billing-nav";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { Section } from "@/components/admin/section";
import { StatusBadge } from "@/components/admin/status-badge";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { previousMonth } from "@/lib/admin/date-range";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount } from "@/lib/admin/money-input";
import { tierRangeLabel } from "@/lib/admin/tiers";
import { useToday } from "@/lib/admin/today";
import { api } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

const STATUSES = ["draft", "open", "paid", "void", "uncollectible"] as const;
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

export function InvoicesList() {
  const [status, setStatus] = useState<(typeof STATUSES)[number] | "">("");
  const { query, rows } = useAdminList(adminKeys.invoices.list({ status }), async (after) =>
    unwrap(await api.GET("/api/v1/admin/invoices", { params: { query: { status: orUndefined(status), after, limit: ADMIN_PAGE_SIZE } } })),
  );
  return (
    <>
      <PageHeader
        title="Meters & invoices"
        description="Usage meters with graduated tiers, and the monthly usage invoices they produce."
        actions={<RunInvoices />}
      />
      <BillingNav current="invoices" />
      <FilterBar>
        <FilterField label="Status" htmlFor="invoice-status">
          <NativeSelect
            id="invoice-status"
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
        noun="invoices"
        caption="Usage invoices"
        head={
          <>
            <TableHead>Invoice</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Period</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </>
        }
        empty={<EmptyState icon={<FileTextIcon aria-hidden />} title={status ? "No invoices match" : "No invoices yet"} description="Run invoices for a month once it's over." />}
      >
        {rows.map((inv) => (
          <TableRow key={inv.id}>
            <TableCell>
              <Link href={`/admin/invoices/${inv.id}`} className="font-medium hover:underline">
                Invoice #{inv.id}
              </Link>
              {inv.order_number ? <p className="font-mono text-xs text-muted-foreground">{inv.order_number}</p> : null}
            </TableCell>
            <TableCell>
              <Link href={`/admin/customers/${inv.user_id}`} className="hover:underline">
                {inv.user_email}
              </Link>
            </TableCell>
            <TableCell>
              <DateTime value={inv.period_start} format="month" />
            </TableCell>
            <TableCell>
              <StatusBadge status={inv.status} />
            </TableCell>
            <TableCell className="text-right">
              <Money cents={inv.total_cents} currency={inv.currency} />
            </TableCell>
          </TableRow>
        ))}
      </AdminTable>
    </>
  );
}

function RunInvoices() {
  const id = useId();
  const queryClient = useQueryClient();
  const today = useToday();
  const [periodInput, setPeriod] = useState<string | null>(null);
  const period = periodInput ?? (today ? previousMonth(today) : "");
  const valid = PERIOD.test(period);
  return (
    <ConfirmAction
      trigger="Run invoices"
      triggerVariant="default"
      triggerSize="default"
      title="Run usage invoices"
      description={
        <div className="flex flex-col gap-3 text-left">
          <p>
            Invoices and charges every customer with unbilled usage up to the end of the month. Safe to run again: existing
            invoices are not duplicated. The month must be over.
          </p>
          <div className="flex flex-col gap-1.5 text-foreground">
            <Label htmlFor={id}>Month</Label>
            <Input id={id} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} max={today?.slice(0, 7)} aria-invalid={!valid || undefined} />
          </div>
        </div>
      }
      confirmLabel={valid ? `Run for ${period}` : "Run"}
      pendingLabel="Running…"
      onConfirm={async () => {
        if (!valid) throw new Error("Choose a month");
        const r = unwrap(await api.POST("/api/v1/admin/invoices/run", { body: { period } }));
        await queryClient.invalidateQueries({ queryKey: adminKeys.invoices.all });
        const summary = `${r.period}: ${r.invoices_created} created, ${r.invoices_existing} existing, ${r.charged} charged, ${r.payment_failed} failed`;
        if (r.errors || r.payment_failed) toast.error(`${summary}${r.errors ? `, ${r.errors} errors` : ""}`);
        else toast.success(summary);
      }}
    />
  );
}

export function InvoiceDetail({ invoiceId }: { invoiceId: number }) {
  const invoice = useQuery({
    queryKey: adminKeys.invoices.detail(invoiceId),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/invoices/{invoice_id}", { params: { path: { invoice_id: invoiceId } } })),
  });
  if (invoice.isPending) return <DetailPageSkeleton />;
  if (invoice.isError) {
    return (
      <>
        <PageHeader eyebrow={<BackLink href="/admin/invoices">Invoices</BackLink>} title="Invoice" />
        <ErrorState
          error={invoice.error}
          title={asApiError(invoice.error).isNotFound ? "Invoice not found" : undefined}
          onRetry={() => invoice.refetch()}
          isRetrying={invoice.isFetching}
        />
      </>
    );
  }
  const inv = invoice.data;
  return (
    <>
      <PageHeader
        eyebrow={<BackLink href="/admin/invoices">Invoices</BackLink>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Invoice #{inv.id} <StatusBadge status={inv.status} />
          </span>
        }
        description={
          <>
            {inv.user_email} · <DateTime value={inv.period_start} format="month" />
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Usage lines">
          {inv.lines.length === 0 ? (
            <EmptyState title="No usage lines" />
          ) : (
            <div className="flex flex-col gap-6">
              {inv.lines.map((line) => (
                <div key={line.id} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">
                      {line.meter_name} <span className="font-mono text-xs text-muted-foreground">{line.meter_key}</span>
                    </p>
                    <span className="text-sm">
                      {formatCount(line.quantity)} {line.unit} · <Money cents={line.amount_cents} currency={inv.currency} className="font-semibold" />
                    </span>
                  </div>
                  {line.tier_detail.map((month) => (
                    <Table key={month.period}>
                      <caption className="text-left text-xs text-muted-foreground">
                        {month.period}: {formatCount(month.events)} events, total {formatCount(month.total)}, peak {formatCount(month.peak)}
                        {month.already_billed ? `, ${formatCount(month.already_billed)} already billed` : ""}
                      </caption>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Tier</TableHead>
                          <TableHead className="text-right">Units</TableHead>
                          <TableHead className="text-right">Unit price</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {month.tiers.map((t) => (
                          <TableRow key={t.from_unit}>
                            <TableCell className="tabular-nums">{tierRangeLabel(t.from_unit, t.up_to)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatCount(t.units)}</TableCell>
                            <TableCell className="text-right">
                              <Money cents={t.unit_cents} currency={inv.currency} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Money cents={t.amount_cents} currency={inv.currency} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Section>
        <div className="flex flex-col gap-6">
          <Section title="Summary">
            <Table>
              <TableBody>
                <TableRow>
                  <TableCell>Subtotal</TableCell>
                  <TableCell className="text-right">
                    <Money cents={inv.subtotal_cents} currency={inv.currency} />
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Tax</TableCell>
                  <TableCell className="text-right">
                    <Money cents={inv.tax_cents} currency={inv.currency} />
                  </TableCell>
                </TableRow>
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="text-right font-semibold">
                    <Money cents={inv.total_cents} currency={inv.currency} />
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
            <DetailList
              className="mt-4 sm:grid-cols-1"
              items={[
                { label: "Customer", value: <Link href={`/admin/customers/${inv.user_id}`} className="hover:underline">{inv.user_email}</Link> },
                { label: "Period", value: <><DateTime value={inv.period_start} /> – <DateTime value={inv.period_end} /></> },
                { label: "Finalized", value: <DateTime value={inv.finalized_at} format="datetime" fallback="Not yet" /> },
                { label: "Usage events", value: formatCount(inv.events_count) },
              ]}
            />
          </Section>
          {inv.order ? (
            <Section title={`Order ${inv.order.number}`}>
              <p className="mb-2 text-sm">
                <StatusBadge status={inv.order.status} /> · paid <DateTime value={inv.order.paid_at} fallback="not yet" />
              </p>
              <ul className="flex flex-col gap-2 text-sm">
                {inv.order.payments.map((p, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="capitalize">
                      {p.provider} <StatusBadge status={p.status} />
                    </span>
                    <Money cents={p.amount_cents} currency={p.currency} />
                    {p.failure_message ? <p className="basis-full text-xs text-destructive">{p.failure_message}</p> : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>
    </>
  );
}
