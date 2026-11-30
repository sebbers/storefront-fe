"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageIcon } from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { Section } from "@/components/admin/section";
import { EmptyState } from "@/components/ui/empty-state";
import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "@/components/ui/form";
import { adminKeys } from "@/lib/admin/keys";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

type Product = Schema<"AdminProductOut">;

const imageSchema = z.object({
  url: z.url({ protocol: /^https?$/, error: "Enter a full http(s) image URL" }).max(2000),
  alt: z.string().trim().max(500),
});

export function ProductImages({ product }: { product: Product }) {
  const queryClient = useQueryClient();
  const key = adminKeys.products.detail(product.id);
  const images = [...product.images].sort((a, b) => a.position - b.position);
  const form = useZodForm(imageSchema, { defaultValues: { url: "", alt: "" } });

  const add = useMutation({
    mutationFn: async (v: z.output<typeof imageSchema>) =>
      unwrap(await api.POST("/api/v1/admin/products/{product_id}/images", { params: { path: { product_id: product.id } }, body: v })),
    onSuccess: (image) => {
      queryClient.setQueryData<Product>(key, (old) => (old ? { ...old, images: [...old.images, image] } : old));
      void queryClient.invalidateQueries({ queryKey: adminKeys.products.all, refetchType: "inactive" });
      form.reset();
      toast.success("Image added");
    },
  });

  return (
    <Section title="Images" description="Shown in order on the product page; the first is the thumbnail.">
      <div className="flex flex-col gap-5">
        {images.length === 0 ? (
          <EmptyState icon={<ImageIcon aria-hidden />} title="No images" description="Add an image by URL below." />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((image, i) => (
              <li key={image.id} className="flex flex-col gap-2 rounded-lg border p-2">
                {/* Admin-entered URLs can be on any host, so next/image's allow-list doesn't apply. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={image.alt} className="aspect-[4/3] w-full rounded-md bg-muted object-cover" loading="lazy" />
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">#{i + 1}</span> {image.alt || <em>No alt text</em>}
                  </p>
                  <ConfirmAction
                    trigger="Remove"
                    triggerVariant="ghost"
                    triggerSize="xs"
                    triggerLabel={`Remove image ${i + 1}`}
                    title="Remove this image?"
                    description="It disappears from the product page right away."
                    confirmLabel="Remove image"
                    destructive
                    onConfirm={async () => {
                      unwrap(
                        await api.DELETE("/api/v1/admin/products/{product_id}/images/{image_id}", {
                          params: { path: { product_id: product.id, image_id: image.id } },
                        }),
                      );
                      queryClient.setQueryData<Product>(key, (old) =>
                        old ? { ...old, images: old.images.filter((x) => x.id !== image.id) } : old,
                      );
                      toast.success("Image removed");
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <Form form={form} onSubmit={(v) => add.mutateAsync(v)} aria-label="Add image" className="gap-4">
          <FormRootError />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="url" label="Image URL" type="url" placeholder="https://…" autoComplete="off" />
            <TextField name="alt" label="Alt text" description="Describe the image for screen readers." autoComplete="off" />
          </div>
          <SubmitButton pendingLabel="Adding…" className="self-start">
            Add image
          </SubmitButton>
        </Form>
      </div>
    </Section>
  );
}
