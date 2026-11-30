"use client";

import { ChevronDownIcon, ScrollTextIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { JsonView } from "@/components/admin/json-view";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { dayRangeToInstants } from "@/lib/admin/date-range";
import { ADMIN_PAGE_SIZE, orUndefined, useAdminList, useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** Where an audited entity lives in the console, when it has a page. */
export function entityHref(type: string, id: number | null): string | null {
  if (id === null) return null;
  const pages: Record<string, string> = {
    order: "/admin/orders",
    product: "/admin/products",
    user: "/admin/customers",
    experiment: "/admin/experiments",
    invoice: "/admin/invoices",
  };
  return pages[type] ? `${pages[type]}/${id}` : null;
}

const positiveInt = (v: string) => (/^[1-9]\d{0,15}$/.test(v.trim()) ? Number(v.trim()) : undefined);

export function AuditLog() {
  const [actor, setActor] = useState("");
  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [action, setAction] = useState("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());
  const raw = useMemo(() => ({ actor, entityType, entityId, action, fromDay, toDay }), [actor, entityType, entityId, action, fromDay, toDay]);
  const filters = useDebouncedValue(raw);
  const range = dayRangeToInstants({ from: filters.fromDay, to: filters.toDay });
  const badId = (v: string) => v.trim() !== "" && positiveInt(v) === undefined;

  const { query, rows } = useAdminList(adminKeys.audit(filters), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/audit", {
        params: {
          query: {
            actor_id: positiveInt(filters.actor),
            entity_type: orUndefined(filters.entityType.trim()),
            entity_id: positiveInt(filters.entityId),
            action: orUndefined(filters.action.trim()),
            from: range.from,
            to: range.to,
            after,
            limit: ADMIN_PAGE_SIZE,
          },
        },
      }),
    ),
  );
  const toggle = (id: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const any = actor || entityType || entityId || action || fromDay || toDay;

  return (
    <>
      <PageHeader title="Audit log" description="Every admin and system change, with what it looked like before and after." />
      <FilterBar>
        <FilterField label="Action" htmlFor="audit-action">
          <Input id="audit-action" type="search" placeholder="refund.created" value={action} onChange={(e) => setAction(e.target.value)} autoComplete="off" />
        </FilterField>
        <FilterField label="Entity type" htmlFor="audit-entity-type">
          <Input id="audit-entity-type" type="search" placeholder="order" value={entityType} onChange={(e) => setEntityType(e.target.value)} className="w-32" autoComplete="off" />
        </FilterField>
        <FilterField label="Entity id" htmlFor="audit-entity-id">
          <Input
            id="audit-entity-id"
            inputMode="numeric"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            className="w-28"
            aria-invalid={badId(entityId) || undefined}
            aria-describedby={badId(entityId) ? "audit-id-error" : undefined}
          />
        </FilterField>
        <FilterField label="Actor (user id)" htmlFor="audit-actor">
          <Input
            id="audit-actor"
            inputMode="numeric"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            className="w-28"
            aria-invalid={badId(actor) || undefined}
            aria-describedby={badId(actor) ? "audit-id-error" : undefined}
          />
        </FilterField>
        <FilterField label="From" htmlFor="audit-from">
          <Input id="audit-from" type="date" value={fromDay} onChange={(e) => setFromDay(e.target.value)} className="w-40" />
        </FilterField>
        <FilterField label="To" htmlFor="audit-to">
          <Input id="audit-to" type="date" value={toDay} onChange={(e) => setToDay(e.target.value)} className="w-40" />
        </FilterField>
        {any ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setActor("");
              setEntityType("");
              setEntityId("");
              setAction("");
              setFromDay("");
              setToDay("");
            }}
          >
            Clear filters
          </Button>
        ) : null}
        {badId(entityId) || badId(actor) ? (
          <p id="audit-id-error" role="alert" className="basis-full text-sm text-destructive">
            Ids are whole numbers; that filter is ignored until it is one.
          </p>
        ) : null}
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={4}
        noun="entries"
        caption="Audit log"
        head={
          <>
            <TableHead>Action</TableHead>
            <TableHead>Entity</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>When</TableHead>
          </>
        }
        empty={<EmptyState icon={<ScrollTextIcon aria-hidden />} title={any ? "No entries match" : "Nothing audited yet"} />}
      >
        {rows.map((a) => {
          const expanded = open.has(a.id);
          const href = entityHref(a.entity_type, a.entity_id);
          return (
            <Fragment key={a.id}>
              <TableRow>
                <TableCell>
                  <button type="button" className="inline-flex items-center gap-1 font-mono text-sm hover:underline" aria-expanded={expanded} onClick={() => toggle(a.id)}>
                    <ChevronDownIcon className={cn("size-4 transition-transform", !expanded && "-rotate-90")} aria-hidden />
                    {a.action}
                  </button>
                </TableCell>
                <TableCell>
                  {href ? (
                    <Link href={href} className="hover:underline">
                      {a.entity_type} #{a.entity_id}
                    </Link>
                  ) : (
                    <>
                      {a.entity_type}
                      {a.entity_id !== null ? ` #${a.entity_id}` : ""}
                    </>
                  )}
                </TableCell>
                <TableCell>{a.actor_email ?? (a.actor_id !== null ? `User #${a.actor_id}` : <span className="text-muted-foreground">System</span>)}</TableCell>
                <TableCell>
                  <DateTime value={a.created_at} format="datetime" />
                </TableCell>
              </TableRow>
              {expanded ? (
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableCell colSpan={4} className="whitespace-normal">
                    <div className="grid gap-3 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-1 text-xs font-semibold text-muted-foreground uppercase">Before</h3>
                        <JsonView value={a.before} label="before" />
                      </div>
                      <div>
                        <h3 className="mb-1 text-xs font-semibold text-muted-foreground uppercase">After</h3>
                        <JsonView value={a.after} label="after" />
                      </div>
                    </div>
                    {a.request_id ? <p className="mt-2 text-xs text-muted-foreground">Request {a.request_id}</p> : null}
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
