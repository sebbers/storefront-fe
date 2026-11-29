import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { nextSort, SortableTableHead, TableLoadMore, type SortState } from "./data-table";
import { Table, TableHeader, TableRow } from "./table";

describe("nextSort", () => {
  it("starts a new column at the default direction and flips the same column", () => {
    expect(nextSort(null, "total")).toEqual({ column: "total", direction: "desc" });
    expect(nextSort({ column: "created_at", direction: "desc" }, "total", "asc")).toEqual({ column: "total", direction: "asc" });
    expect(nextSort({ column: "total", direction: "desc" }, "total")).toEqual({ column: "total", direction: "asc" });
    expect(nextSort({ column: "total", direction: "asc" }, "total")).toEqual({ column: "total", direction: "desc" });
  });
});

function SortableTable({ onChange }: { onChange: (s: SortState<"created_at" | "total">) => void }) {
  const [sort, setSort] = useState<SortState<"created_at" | "total">>({ column: "created_at", direction: "desc" });
  const update = (s: SortState<"created_at" | "total">) => {
    setSort(s);
    onChange(s);
  };
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortableTableHead column="created_at" sort={sort} onSortChange={update}>
            Date
          </SortableTableHead>
          <SortableTableHead column="total" sort={sort} onSortChange={update} align="right">
            Total
          </SortableTableHead>
        </TableRow>
      </TableHeader>
    </Table>
  );
}

describe("SortableTableHead", () => {
  it("exposes aria-sort and toggles with the keyboard", async () => {
    const onChange = vi.fn();
    render(<SortableTable onChange={onChange} />);
    const [date, total] = screen.getAllByRole("columnheader");
    expect(date).toHaveAttribute("aria-sort", "descending");
    expect(total).toHaveAttribute("aria-sort", "none");

    screen.getByRole("button", { name: "Total" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ column: "total", direction: "desc" });
    expect(total).toHaveAttribute("aria-sort", "descending");
    expect(date).toHaveAttribute("aria-sort", "none");

    await userEvent.click(screen.getByRole("button", { name: "Total" }));
    expect(total).toHaveAttribute("aria-sort", "ascending");
  });
});

describe("TableLoadMore", () => {
  it("shows the count and loads more", async () => {
    const onLoadMore = vi.fn();
    render(<TableLoadMore count={50} hasNextPage isFetchingNextPage={false} onLoadMore={onLoadMore} noun="orders" />);
    expect(screen.getByText("Showing 50 orders")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("disables the button while fetching and hides it at the end", () => {
    const { rerender } = render(<TableLoadMore count={50} hasNextPage isFetchingNextPage onLoadMore={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    rerender(<TableLoadMore count={73} hasNextPage={false} isFetchingNextPage={false} onLoadMore={vi.fn()} noun="orders" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Showing 73 orders (all)")).toBeInTheDocument();
  });
});
