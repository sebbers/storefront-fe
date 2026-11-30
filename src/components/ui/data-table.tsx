"use client";

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, Loader2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Helpers for API-backed tables. List endpoints use keyset pagination (`?after=<cursor>`) and
 * separate `sort` + `direction` params, so tables get a "Load more" footer (no page numbers)
 * and sortable headers that map straight onto those params. Pair with useInfiniteQuery:
 *
 *   const [sort, setSort] = useState<SortState<"created_at" | "total">>({ column: "created_at", direction: "desc" });
 *   const query = useInfiniteQuery({
 *     queryKey: ["admin", "orders", sort],
 *     initialPageParam: undefined as string | undefined,
 *     queryFn: async ({ pageParam }) => unwrap(await api.GET("/api/v1/admin/orders", {
 *       params: { query: { sort: sort.column, direction: sort.direction, after: pageParam } } })),
 *     getNextPageParam: nextCursor,
 *   });
 *   const rows = flattenPages(query.data?.pages);
 *
 * A cursor only continues the sort it came from, so the sort belongs in the query key.
 */

export type SortDirection = "asc" | "desc";
export interface SortState<Column extends string = string> {
  column: Column;
  direction: SortDirection;
}

/** Next state when a header is clicked: a new column starts at `defaultDirection`, the same one flips. */
export function nextSort<Column extends string>(
  current: SortState<Column> | null,
  column: Column,
  defaultDirection: SortDirection = "desc",
): SortState<Column> {
  if (!current || current.column !== column) return { column, direction: defaultDirection };
  return { column, direction: current.direction === "asc" ? "desc" : "asc" };
}

type SortableTableHeadProps<Column extends string> = {
  column: Column;
  sort: SortState<Column> | null;
  onSortChange: (sort: SortState<Column>) => void;
  /** Direction on first click. Default "desc" (newest / biggest first). */
  defaultDirection?: SortDirection;
  align?: "left" | "right";
  children: React.ReactNode;
  className?: string;
};

/** A <th> with a button that sorts by `column`; sets aria-sort for screen readers. */
export function SortableTableHead<Column extends string>({
  column,
  sort,
  onSortChange,
  defaultDirection = "desc",
  align = "left",
  children,
  className,
}: SortableTableHeadProps<Column>) {
  const active = sort?.column === column;
  const direction = active ? sort!.direction : null;
  const Icon = direction === "asc" ? ArrowUpIcon : direction === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
  return (
    <TableHead
      aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}
      className={cn(align === "right" && "text-right", className)}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn("-mx-2 h-7 gap-1 px-2 font-medium", align === "right" && "flex-row-reverse", !active && "text-muted-foreground")}
        onClick={() => onSortChange(nextSort(sort, column, defaultDirection))}
      >
        {children}
        <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden />
      </Button>
    </TableHead>
  );
}

type TableLoadMoreProps = {
  /** Rows shown so far. */
  count: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  /** "orders" in "Showing 50 orders". */
  noun?: string;
  className?: string;
};

/** Footer under a keyset-paginated table: "Showing 50 orders" + "Load more". */
export function TableLoadMore({ count, hasNextPage, isFetchingNextPage, onLoadMore, noun = "rows", className }: TableLoadMoreProps) {
  return (
    <div
      data-slot="table-load-more"
      className={cn("flex flex-col items-center justify-between gap-2 border-t px-2 py-3 text-sm text-muted-foreground sm:flex-row", className)}
    >
      <span aria-live="polite">
        Showing {count.toLocaleString("en-US")} {noun}
        {hasNextPage ? "" : count > 0 ? " (all)" : ""}
      </span>
      {hasNextPage ? (
        <Button type="button" variant="outline" size="sm" onClick={onLoadMore} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}

/** Placeholder rows while the first page loads. */
export function TableSkeletonRows({ rows = 5, columns }: { rows?: number; columns: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <TableRow key={r} aria-hidden>
          {Array.from({ length: columns }, (_, c) => (
            <TableCell key={c}>
              <Skeleton className={cn("h-4", c === 0 ? "w-32" : "w-20")} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/** A full-width row for empty or error content inside a table body. */
export function TableMessageRow({ columns, children }: { columns: number; children: React.ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="p-0 whitespace-normal">
        {children}
      </TableCell>
    </TableRow>
  );
}
