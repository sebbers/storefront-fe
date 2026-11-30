"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, PackageIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import * as z from "zod";

import { AdminTable } from "@/components/admin/admin-table";
import { FilterBar, FilterField } from "@/components/admin/filter-bar";
import { SelectField } from "@/components/admin/form-fields";
import { NativeSelect, enumOptions } from "@/components/admin/native-select";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { DateTime } from "@/components/ui/date-time";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { useAdminList, useDebouncedValue, orUndefined, ADMIN_PAGE_SIZE } from "@/lib/admin/hooks";
import { adminKeys } from "@/lib/admin/keys";
import { slugify } from "@/lib/admin/slug";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

const STATUSES = ["draft", "active", "archived"] as const;
type Status = (typeof STATUSES)[number];

export function useCategories() {
  return useQuery({
    queryKey: adminKeys.categories,
    queryFn: async () => unwrap(await api.GET("/api/v1/admin/categories")),
    staleTime: 5 * 60_000,
  });
}

export function ProductsList() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [category, setCategory] = useState("");
  const q = useDebouncedValue(search.trim());
  const categories = useCategories();
  const filters = { q, status, category };

  const { query, rows } = useAdminList(adminKeys.products.list(filters), async (after) =>
    unwrap(
      await api.GET("/api/v1/admin/products", {
        params: {
          query: { q: orUndefined(q), status: orUndefined(status), category: orUndefined(category), after, limit: ADMIN_PAGE_SIZE },
        },
      }),
    ),
  );
  const filtered = !!(q || status || category);

  return (
    <>
      <PageHeader
        title="Products"
        description="Software, subscriptions and usage plans in the catalog."
        actions={<NewProductDialog />}
      />
      <FilterBar>
        <FilterField label="Search" htmlFor="product-search" className="w-full sm:w-72">
          <Input
            id="product-search"
            type="search"
            placeholder="Name or slug"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FilterField>
        <FilterField label="Status" htmlFor="product-status">
          <NativeSelect
            id="product-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Status | "")}
            placeholder="All statuses"
            options={enumOptions(STATUSES)}
          />
        </FilterField>
        <FilterField label="Category" htmlFor="product-category">
          <NativeSelect
            id="product-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="All categories"
            options={(categories.data ?? []).map((c) => ({ value: c.slug, label: c.name }))}
          />
        </FilterField>
      </FilterBar>
      <AdminTable
        query={query}
        count={rows.length}
        columns={6}
        noun="products"
        caption="Products"
        head={
          <>
            <TableHead>Product</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Active prices</TableHead>
            <TableHead>Delivers</TableHead>
            <TableHead>Updated</TableHead>
          </>
        }
        empty={
          filtered ? (
            <EmptyState title="No products match" description="Try another search or clear the filters." />
          ) : (
            <EmptyState icon={<PackageIcon aria-hidden />} title="No products yet" description="Create your first product to start selling." />
          )
        }
      >
        {rows.map((p) => (
          <ProductRow key={p.id} product={p} />
        ))}
      </AdminTable>
    </>
  );
}

function ProductRow({ product }: { product: Schema<"AdminProductSummary"> }) {
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          {product.image ? (
            // Admin-entered image URLs can be on any host, so next/image's allow-list doesn't apply.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.image.url} alt="" className="size-9 rounded-md object-cover" loading="lazy" />
          ) : (
            <div className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <PackageIcon className="size-4" aria-hidden />
            </div>
          )}
          <div className="min-w-0">
            <Link href={`/admin/products/${product.id}`} className="font-medium hover:underline">
              {product.name}
            </Link>
            <p className="font-mono text-xs text-muted-foreground">{product.slug}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <StatusBadge status={product.status} />
      </TableCell>
      <TableCell>{product.category?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell className="text-right tabular-nums">{product.active_price_count}</TableCell>
      <TableCell>
        {product.delivers_license_key ? (
          <span className="inline-flex items-center gap-1 text-sm">
            <KeyRoundIcon className="size-3.5" aria-hidden /> License key
          </span>
        ) : (
          <span className="text-muted-foreground">Download</span>
        )}
      </TableCell>
      <TableCell>
        <DateTime value={product.updated_at} format="relative" />
      </TableCell>
    </TableRow>
  );
}

const newProductSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200),
  slug: z
    .string()
    .trim()
    .min(1, "Enter a slug")
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes"),
  category_id: z.string(),
});

function NewProductDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const form = useZodForm(newProductSchema, { defaultValues: { name: "", slug: "", category_id: "" } });
  // The slug follows the name until the admin edits it.
  const [slugEdited, setSlugEdited] = useState(false);
  const name = useWatch({ control: form.control, name: "name" });
  useEffect(() => {
    if (!slugEdited) form.setValue("slug", slugify(name ?? ""));
  }, [name, slugEdited, form]);
  const create = useMutation({
    mutationFn: async (values: z.output<typeof newProductSchema>) =>
      unwrap(
        await api.POST("/api/v1/admin/products", {
          body: {
            name: values.name,
            slug: values.slug,
            status: "draft",
            description: "",
            delivers_license_key: false,
            category_id: values.category_id ? Number(values.category_id) : null,
          },
        }),
      ),
    onSuccess: (product) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.products.all });
      queryClient.setQueryData(adminKeys.products.detail(product.id), product);
      setOpen(false);
      router.push(`/admin/products/${product.id}`);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          form.reset();
          setSlugEdited(false);
        }
      }}
    >
      <DialogTrigger render={<Button />}>
        <PlusIcon aria-hidden /> New product
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New product</DialogTitle>
          <DialogDescription>It starts as a draft. Add prices, images and keys, then set it active.</DialogDescription>
        </DialogHeader>
        <Form form={form} onSubmit={(values) => create.mutateAsync(values)}>
          <FormRootError />
          <TextField name="name" label="Name" autoComplete="off" />
          <TextField
            name="slug"
            label="Slug"
            description="Used in the product URL: /p/<slug>"
            autoComplete="off"
            onInput={() => setSlugEdited(true)}
          />
          <SelectField
            name="category_id"
            label="Category"
            placeholder="No category"
            options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
          />
          <SubmitButton pendingLabel="Creating…">Create draft</SubmitButton>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
