"use client";

import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import { NativeSelect } from "@/components/admin/native-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebouncedValue } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/errors";
import { formatPrice } from "@/lib/money";

/** Products matching a search, for pickers (first 50). */
export function useProductSearch(search: string) {
  const q = useDebouncedValue(search.trim());
  return useQuery({
    queryKey: adminKeys.products.list({ q, picker: true }),
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/products", { params: { query: { q: q || undefined, limit: 50 } } })),
    placeholderData: (previous) => previous,
  });
}

type ProductSelectProps = {
  label?: string;
  value: number | null;
  onChange: (productId: number | null) => void;
  error?: string | null;
  description?: string;
};

/** Search box + select for one product. */
export function ProductSelect({ label = "Product", value, onChange, error, description }: ProductSelectProps) {
  const id = useId();
  const [search, setSearch] = useState("");
  const products = useProductSearch(search);
  const options = (products.data?.items ?? []).map((p) => ({
    value: String(p.id),
    label: `${p.name}${p.status === "active" ? "" : ` (${p.status})`}`,
  }));
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${id}-search`}>Find a {label.toLowerCase()}</Label>
      <Input
        id={`${id}-search`}
        type="search"
        placeholder="Search by name or slug"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        autoComplete="off"
      />
      <Label htmlFor={`${id}-select`}>{label}</Label>
      <NativeSelect
        id={`${id}-select`}
        value={value === null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        placeholder={products.isPending ? "Loading…" : options.length ? "Choose…" : "No products match"}
        options={options}
        className="w-full"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : description ? `${id}-desc` : undefined}
      />
      {description && !error ? (
        <p id={`${id}-desc`} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type PriceSelectProps = {
  productId: number | null;
  value: number | null;
  onChange: (priceId: number | null) => void;
  error?: string | null;
};

/** The active prices of a product. */
export function PriceSelect({ productId, value, onChange, error }: PriceSelectProps) {
  const id = useId();
  const product = useQuery({
    queryKey: adminKeys.products.detail(productId ?? 0),
    queryFn: async () =>
      unwrap(await api.GET("/api/v1/admin/products/{product_id}", { params: { path: { product_id: productId! } } })),
    enabled: productId !== null,
  });
  const prices = (product.data?.prices ?? []).filter((p) => p.active);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Price</Label>
      <NativeSelect
        id={id}
        value={value === null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        disabled={productId === null}
        placeholder={
          productId === null ? "Choose a product first" : product.isPending ? "Loading…" : prices.length ? "Choose…" : "No active prices"
        }
        options={prices.map((p) => ({ value: String(p.id), label: formatPrice(p) }))}
        className="w-full"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type ProductMultiSelectProps = {
  value: number[];
  onChange: (ids: number[]) => void;
  /** Names for ids already selected but not in the current search results. */
  knownNames?: Record<number, string>;
  label?: string;
  description?: string;
};

/** Search + checkboxes for a set of products (discount scope). Selected products show as removable chips. */
export function ProductMultiSelect({ value, onChange, knownNames = {}, label = "Products", description }: ProductMultiSelectProps) {
  const id = useId();
  const [search, setSearch] = useState("");
  const products = useProductSearch(search);
  const [names, setNames] = useState<Record<number, string>>(knownNames);
  const items = products.data?.items ?? [];
  const selected = new Set(value);

  function toggle(productId: number, name: string) {
    setNames((n) => ({ ...n, [productId]: name }));
    onChange(selected.has(productId) ? value.filter((v) => v !== productId) : [...value, productId]);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      {value.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected products">
          {value.map((pid) => (
            <li key={pid}>
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== pid))}
                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs hover:bg-secondary/70"
                aria-label={`Remove ${names[pid] ?? knownNames[pid] ?? `product ${pid}`}`}
              >
                {names[pid] ?? knownNames[pid] ?? `Product #${pid}`} <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Label htmlFor={`${id}-search`} className="sr-only">
        Search products
      </Label>
      <Input
        id={`${id}-search`}
        type="search"
        placeholder="Search products to add"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        autoComplete="off"
      />
      <div className="max-h-44 overflow-y-auto rounded-lg border p-1">
        {products.isPending ? (
          <p className="p-2 text-sm text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">No products match.</p>
        ) : (
          items.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" className="size-4 accent-primary" checked={selected.has(p.id)} onChange={() => toggle(p.id, p.name)} />
              {p.name}
              {p.status !== "active" ? <span className="text-xs text-muted-foreground">({p.status})</span> : null}
            </label>
          ))
        )}
      </div>
    </fieldset>
  );
}
