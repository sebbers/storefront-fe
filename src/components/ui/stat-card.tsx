import { ArrowDownRightIcon, ArrowUpRightIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  /** Pre-formatted: pass <Money /> or a formatted number, never a raw float. */
  value: React.ReactNode;
  /** Secondary line under the value ("vs. previous 30 days", "12 active"). */
  hint?: React.ReactNode;
  /**
   * Change against a comparison period, already formatted ("+12%"), with its direction.
   * `good` decides the color: churn going up is bad.
   */
  delta?: { label: string; direction: "up" | "down" | "flat"; good?: boolean };
  icon?: React.ReactNode;
  loading?: boolean;
  className?: string;
};

/** One dashboard number (MRR, active subscriptions, churn). Shows a skeleton while loading. */
export function StatCard({ label, value, hint, delta, icon, loading = false, className }: StatCardProps) {
  return (
    <Card data-slot="stat-card" className={cn("gap-0", className)} aria-busy={loading || undefined}>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{label}</span>
          {icon ? <span className="[&_svg]:size-4" aria-hidden>{icon}</span> : null}
        </div>
        {loading ? (
          <Skeleton className="h-8 w-28" />
        ) : (
          <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
        )}
        {loading ? (
          <Skeleton className="h-4 w-20" />
        ) : delta || hint ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {delta ? (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 font-medium",
                  delta.direction !== "flat" && delta.good === true && "text-success",
                  delta.direction !== "flat" && delta.good === false && "text-destructive",
                )}
              >
                {delta.direction === "up" ? <ArrowUpRightIcon className="size-3.5" aria-hidden /> : null}
                {delta.direction === "down" ? <ArrowDownRightIcon className="size-3.5" aria-hidden /> : null}
                {delta.label}
              </span>
            ) : null}
            {hint ? <span>{hint}</span> : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
