"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { CheckboxField, SelectField } from "@/components/admin/form-fields";
import { Markdown } from "@/components/admin/markdown";
import { enumOptions } from "@/components/admin/native-select";
import { useCategories } from "@/components/admin/products/products-list";
import { Section } from "@/components/admin/section";
import { FormField, Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { adminKeys } from "@/lib/admin/keys";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

type Product = Schema<"AdminProductOut">;

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(200),
  slug: z
    .string()
    .trim()
    .min(1, "Enter a slug")
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes"),
  description: z.string().max(50_000, "At most 50,000 characters"),
  status: z.enum(["draft", "active", "archived"]),
  category_id: z.string(),
  delivers_license_key: z.boolean(),
  download_url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full http(s) URL" }).max(2000)]),
});

function defaults(p: Product): z.input<typeof schema> {
  return {
    name: p.name,
    slug: p.slug,
    description: p.description,
    status: p.status,
    category_id: p.category ? String(p.category.id) : "",
    delivers_license_key: p.delivers_license_key,
    download_url: p.download_url ?? "",
  };
}

export function ProductDetailsForm({ product }: { product: Product }) {
  const queryClient = useQueryClient();
  const categories = useCategories();
  const form = useZodForm(schema, { defaultValues: defaults(product) });
  const description = useWatch({ control: form.control, name: "description" });
  const [tab, setTab] = useState<string | number | null>("write");

  const save = useMutation({
    mutationFn: async (values: z.output<typeof schema>) =>
      unwrap(
        await api.PATCH("/api/v1/admin/products/{product_id}", {
          params: { path: { product_id: product.id } },
          body: {
            ...values,
            category_id: values.category_id ? Number(values.category_id) : null,
            download_url: values.download_url || null,
          },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(adminKeys.products.detail(product.id), updated);
      void queryClient.invalidateQueries({ queryKey: adminKeys.products.all, refetchType: "inactive" });
      form.reset(defaults(updated));
      toast.success("Product saved");
    },
  });

  return (
    <Section title="Details" description="What customers see on the product page.">
      <Form form={form} onSubmit={(values) => save.mutateAsync(values)}>
        <FormRootError />
        <div className="grid gap-5 md:grid-cols-2">
          <TextField name="name" label="Name" autoComplete="off" />
          <TextField name="slug" label="Slug" description={`Store URL: /p/${product.slug}`} autoComplete="off" />
          <SelectField name="status" label="Status" options={enumOptions(["draft", "active", "archived"])} description="Only active products are sold." />
          <SelectField
            name="category_id"
            label="Category"
            placeholder="No category"
            options={(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
          />
        </div>
        <FormField<z.input<typeof schema>, "description">
          name="description"
          label="Description"
          description="Markdown: **bold**, lists, links, headings."
          render={({ field, controlProps }) => (
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="write">Write</TabsTrigger>
                <TabsTrigger value="preview">Preview</TabsTrigger>
              </TabsList>
              <TabsContent value="write" keepMounted>
                <Textarea {...field} {...controlProps} rows={12} className="font-mono text-xs" />
              </TabsContent>
              <TabsContent value="preview" className="min-h-40 rounded-lg border p-4">
                {description?.trim() ? <Markdown source={description} /> : <p className="text-muted-foreground">Nothing to preview yet.</p>}
              </TabsContent>
            </Tabs>
          )}
        />
        <div className="grid gap-5 md:grid-cols-2">
          <CheckboxField
            name="delivers_license_key"
            label="Delivers a license key"
            description="Each paid order line gets a key from this product's pool."
          />
          <TextField name="download_url" label="Download URL" type="url" placeholder="https://…" description="Shown on the receipt and in the account. Leave empty for none." />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
          {form.formState.isDirty ? <span className="text-sm text-muted-foreground">Unsaved changes</span> : null}
        </div>
      </Form>
    </Section>
  );
}
