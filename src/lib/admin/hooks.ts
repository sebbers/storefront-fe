"use client";

import { keepPreviousData, useInfiniteQuery, type QueryKey } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { flattenPages, nextCursor, type KeysetPage } from "@/lib/api";

export const ADMIN_PAGE_SIZE = 50;

/**
 * A keyset-paginated admin list: `fetchPage(after)` returns one `{ items, next_cursor }` page.
 * The filters (and sort) must be part of `queryKey`, since a cursor only continues the query it
 * came from. While new filters load, the previous rows stay on screen (no flash of skeleton).
 */
export function useAdminList<T>(queryKey: QueryKey, fetchPage: (after: string | undefined) => Promise<KeysetPage<T>>) {
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    getNextPageParam: nextCursor,
    placeholderData: keepPreviousData,
  });
  return { query, rows: flattenPages(query.data?.pages) };
}

/** `value`, updated only after it has been stable for `delayMs` (search-as-you-type). */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Hand the browser a file to save (CSV exports). */
export function downloadFile(filename: string, contents: BlobPart, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Empty strings become undefined, so optional filters are left out of the query string. */
export function orUndefined<T extends string>(value: T | "" | null | undefined): T | undefined {
  return value === "" || value === null || value === undefined ? undefined : value;
}
