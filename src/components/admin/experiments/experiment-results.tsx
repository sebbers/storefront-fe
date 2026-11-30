"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";

import { BackLink } from "@/components/admin/back-link";
import { DetailPageSkeleton } from "@/components/admin/detail-skeleton";
import { ExperimentActions } from "@/components/admin/experiments/experiment-actions";
import { Section } from "@/components/admin/section";
import { StatusBadge } from "@/components/admin/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminKeys } from "@/lib/admin/keys";
import { formatCount, formatPercent, formatPoints, formatPValue } from "@/lib/admin/money-input";
import { api, type Schema } from "@/lib/api";
import { asApiError, unwrap } from "@/lib/errors";

type Results = Schema<"ExperimentResults">;

export function ExperimentResults({ experimentId }: { experimentId: number }) {
  const results = useQuery({
    queryKey: adminKeys.experiments.results(experimentId),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/experiments/{experiment_id}/results", { params: { path: { experiment_id: experimentId } } })),
    refetchInterval: (q) => (q.state.data?.experiment.status === "running" ? 60_000 : false),
  });

  if (results.isPending) return <DetailPageSkeleton />;
  if (results.isError) {
    return (
      <>
        <PageHeader eyebrow={<BackLink href="/admin/experiments">Experiments</BackLink>} title="Experiment" />
        <ErrorState
          error={results.error}
          title={asApiError(results.error).isNotFound ? "Experiment not found" : undefined}
          onRetry={() => results.refetch()}
          isRetrying={results.isFetching}
        />
      </>
    );
  }
  const { experiment: e } = results.data;
  return (
    <>
      <PageHeader
        eyebrow={<BackLink href="/admin/experiments">Experiments</BackLink>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono">{e.key}</span> <StatusBadge status={e.status} />
          </span>
        }
        description={
          <>
            {e.description ? <>{e.description} · </> : null}
            {e.started_at ? (
              <>
                Ran <DateTime value={e.started_at} /> – <DateTime value={e.stopped_at} fallback="now" />
              </>
            ) : (
              "Not started yet"
            )}
          </>
        }
        actions={<ExperimentActions experiment={e} afterDelete="/admin/experiments" />}
      />
      <ResultsBody data={results.data} />
    </>
  );
}

function ResultsBody({ data }: { data: Results }) {
  const { variants, sample_ratio: srm, warnings } = data;
  const totalVisitors = variants.reduce((s, v) => s + v.visitors, 0);
  const totalWeight = variants.reduce((s, v) => s + v.weight, 0) || 1;
  return (
    <div className="flex flex-col gap-6">
      {srm?.mismatch ? (
        <Alert variant="warning" role="alert">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Sample ratio mismatch</AlertTitle>
          <AlertDescription>
            Visitors aren&apos;t split the way the weights say (χ² = {srm.chi_square.toFixed(2)}, p {formatPValue(srm.p_value).startsWith("<") ? "" : "= "}{formatPValue(srm.p_value)}). Assignment or
            tracking may be broken; don&apos;t trust these results until it&apos;s explained.
          </AlertDescription>
        </Alert>
      ) : null}
      {warnings.filter((w) => !srm?.mismatch || !/sample ratio/i.test(w)).map((w) => (
        <Alert key={w} variant="warning">
          <CircleAlertIcon aria-hidden />
          <AlertDescription>{w}</AlertDescription>
        </Alert>
      ))}
      {totalVisitors === 0 ? (
        <EmptyState title="No visitors yet" description="Results appear once visitors are assigned to variants." />
      ) : null}
      <Section title="Results by variant" description="Each variant compared with the control.">
        <Table>
          <caption className="sr-only">Results by variant</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Variant</TableHead>
              <TableHead className="text-right">Visitors</TableHead>
              <TableHead className="text-right">Conversions</TableHead>
              <TableHead className="text-right">Conversion</TableHead>
              <TableHead className="text-right">Revenue / visitor</TableHead>
              <TableHead className="text-right">Difference</TableHead>
              <TableHead>95% interval</TableHead>
              <TableHead className="text-right">p-value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {variants.map((v, i) => (
              <TableRow key={v.key}>
                <TableCell className="whitespace-normal">
                  <span className="font-mono font-medium">{v.key}</span>{" "}
                  {v.is_control ? <Badge variant="outline">Control</Badge> : null}
                  <p className="text-xs text-muted-foreground">
                    Weight {Math.round((v.weight / totalWeight) * 100)}%
                    {srm ? ` · expected ${formatCount(Math.round(srm.expected_visitors[i] ?? 0))} visitors` : ""}
                  </p>
                  {v.warnings.map((w) => (
                    <p key={w} className="text-xs text-warning">
                      {w}
                    </p>
                  ))}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatCount(v.visitors)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCount(v.conversions)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(v.conversion_rate, 2)}</TableCell>
                <TableCell className="text-right">
                  <Money cents={v.revenue_per_visitor_cents} currency={v.currency} />
                  <p className="text-xs text-muted-foreground">
                    <Money cents={v.revenue_cents} currency={v.currency} /> total
                  </p>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {v.comparison ? (
                    <>
                      {formatPoints(v.comparison.diff)}
                      {v.comparison.relative_lift !== null ? (
                        <p className="text-xs text-muted-foreground">{formatPercent(v.comparison.relative_lift)} relative</p>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="min-w-44">{v.comparison ? <IntervalBar comparison={v.comparison} variants={variants} /> : null}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {v.comparison ? (
                    <>
                      {formatPValue(v.comparison.p_value)}
                      <div className="mt-1">
                        {v.comparison.significant ? <Badge variant="success">Significant</Badge> : <Badge variant="secondary">Not significant</Badge>}
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="mt-3 text-xs text-muted-foreground">
          Significance is p &lt; 0.05 and is only meaningful at the planned sample size: peeking early inflates false positives.
        </p>
        <details className="mt-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer">Method</summary>
          <p className="mt-1">{data.method}</p>
        </details>
      </Section>
    </div>
  );
}

/** The confidence interval for the difference, on a shared scale across variants, with zero marked. */
function IntervalBar({ comparison: c, variants }: { comparison: Schema<"Comparison">; variants: Schema<"VariantResult">[] }) {
  const bound = Math.max(
    0.0001,
    ...variants.flatMap((v) => (v.comparison ? [Math.abs(v.comparison.ci_low), Math.abs(v.comparison.ci_high)] : [])),
  );
  const pos = (x: number) => `${((x + bound) / (2 * bound)) * 100}%`;
  const color = c.significant ? (c.diff > 0 ? "bg-success" : "bg-destructive") : "bg-muted-foreground";
  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-3" aria-hidden>
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <div className="absolute top-0 h-3 w-px bg-foreground/50" style={{ left: "50%" }} />
        <div className={`absolute top-1 h-1 rounded-full ${color}`} style={{ left: pos(c.ci_low), right: `calc(100% - ${pos(c.ci_high)})` }} />
        <div className={`absolute top-0.5 size-2 -translate-x-1/2 rounded-full ${color}`} style={{ left: pos(c.diff) }} />
      </div>
      <span className="text-xs text-muted-foreground tabular-nums">
        {formatPoints(c.ci_low)} to {formatPoints(c.ci_high)}
      </span>
    </div>
  );
}
