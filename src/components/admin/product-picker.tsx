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
