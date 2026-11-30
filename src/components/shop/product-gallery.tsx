"use client";

import { useState } from "react";

import type { CatalogImage } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

import { ProductImage } from "./product-image";

/** The main image plus thumbnails (buttons) to switch it, when there is more than one. */
export function ProductGallery({ images, productName }: { images: CatalogImage[]; productName: string }) {
  const sorted = [...images].sort((a, b) => a.position - b.position);
  const [selected, setSelected] = useState(0);
  const current = sorted[selected] ?? sorted[0] ?? null;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted">
        <ProductImage image={current} fallbackAlt={productName} sizes="(min-width: 1024px) 50vw, 100vw" priority />
      </div>
      {sorted.length > 1 ? (
        <ul className="flex gap-2" aria-label="Product images">
          {sorted.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`Show image ${index + 1} of ${sorted.length}${image.alt ? `: ${image.alt}` : ""}`}
                aria-pressed={index === selected}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-lg border-2 bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:size-20",
                  index === selected ? "border-primary" : "border-transparent opacity-75 hover:opacity-100",
                )}
              >
                <ProductImage image={image} fallbackAlt={productName} sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
