import { DateTime } from "@/components/ui/date-time";
import { EmptyState } from "@/components/ui/empty-state";
import type { Schema } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type Entry = Schema<"TimelineEntry">;

const SOURCE_DOT: Record<Entry["source"], string> = {
  order: "bg-primary",
  payment: "bg-success",
  refund: "bg-warning",
  webhook: "bg-info",
  audit: "bg-muted-foreground",
};

/** "refund.created" -> "Refund created". */
export function timelineLabel(action: string): string {
  const text = action.replace(/[._]/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function detailSummary(detail: Entry["detail"]): string | null {
  if (!detail) return null;
  const parts: string[] = [];
  const currency = typeof detail.currency === "string" ? detail.currency : null;
  for (const key of ["amount_cents", "total_cents"]) {
    const v = detail[key];
    if (currency && typeof v === "number" && Number.isSafeInteger(v)) {
      parts.push(formatMoney(v, currency));
      break;
    }
  }
  for (const key of ["status", "from_status", "to_status", "reason", "type", "provider"]) {
    const v = detail[key];
    if (typeof v === "string" && v) parts.push(`${key.replace(/_/g, " ")}: ${v}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

/** The order's history, newest first, as an ordered list. */
export function OrderTimeline({ entries }: { entries: Entry[] }) {
  if (!entries.length) return <EmptyState title="No events yet" />;
  const sorted = [...entries].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return (
    <ol className="relative flex flex-col gap-4 border-l pl-5" aria-label="Order timeline">
      {sorted.map((e, i) => {
        const summary = detailSummary(e.detail);
        return (
          <li key={`${e.at}-${e.action}-${i}`} className="relative">
            <span aria-hidden className={cn("absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-card", SOURCE_DOT[e.source])} />
            <p className="text-sm font-medium">{timelineLabel(e.action)}</p>
            <p className="text-xs text-muted-foreground">
              <DateTime value={e.at} format="datetime" /> · <span className="capitalize">{e.source}</span>
              {e.actor_email ? ` · by ${e.actor_email}` : ""}
            </p>
            {summary ? <p className="mt-0.5 text-xs text-muted-foreground">{summary}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
