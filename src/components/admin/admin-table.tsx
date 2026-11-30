"use client";

import { ErrorState } from "@/components/ui/error-state";
import { TableLoadMore, TableMessageRow, TableSkeletonRows } from "@/components/ui/data-table";
import { Table, TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type InfiniteLike = {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  isPlaceholderData?: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  refetch: () => unknown;
  fetchNextPage: () => unknown;
};

type AdminTableProps = {
  /** The header cells (<TableHead>/<SortableTableHead>). */
  head: React.ReactNode;
  columns: number;
  query: InfiniteLike;
  count: number;
  /** The rows; only rendered when there is at least one. */
  children: React.ReactNode;
  /** What to show when the list is empty (an <EmptyState>). */
  empty: React.ReactNode;
  noun: string;
  caption?: string;
  className?: string;
};

/**
 * A keyset-paginated table with the three states every list needs: skeleton rows on the first
 * load, an error with retry, an empty state; then "Showing N" + "Load more". While a new filter
 * loads, the old rows stay and fade slightly.
 */
export function AdminTable({ head, columns, query, count, children, empty, noun, caption, className }: AdminTableProps) {
  const stale = query.isPlaceholderData && query.isFetching;
  return (
    <div className={cn("rounded-xl border", className)}>
      <Table aria-busy={query.isFetching || undefined} className={cn(stale && "opacity-60 transition-opacity")}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <TableHeader>
          <TableRow>{head}</TableRow>
        </TableHeader>
        <TableBody>
          {query.isPending ? (
            <TableSkeletonRows columns={columns} />
          ) : query.isError && count === 0 ? (
            <TableMessageRow columns={columns}>
              <ErrorState
                error={query.error}
                onRetry={() => query.refetch()}
                isRetrying={query.isFetching}
                className="rounded-none border-0"
              />
            </TableMessageRow>
          ) : count === 0 ? (
            <TableMessageRow columns={columns}>
              <div className="p-4">{empty}</div>
            </TableMessageRow>
          ) : (
            children
          )}
        </TableBody>
      </Table>
      {!query.isPending && count > 0 ? (
        <TableLoadMore
          count={count}
          noun={noun}
          hasNextPage={query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          onLoadMore={() => query.fetchNextPage()}
        />
      ) : null}
      {query.isError && count > 0 ? (
        <p role="alert" className="border-t px-3 py-2 text-sm text-destructive">
          Couldn&apos;t load more. <button type="button" className="underline" onClick={() => query.refetch()}>Try again</button>
        </p>
      ) : null}
    </div>
  );
}
