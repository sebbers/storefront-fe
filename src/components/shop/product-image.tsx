import { ImageIcon } from "lucide-react";
import Image from "next/image";

import { canOptimiseImage } from "@/lib/shop/images";
import type { CatalogImage } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

type ProductImageProps = {
  image: Pick<CatalogImage, "url" | "alt"> | null | undefined;
  /** Fallback alt text when the image has none (usually the product name). */
  fallbackAlt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
};

/** A product image filling its (relative, sized) parent, or a neutral placeholder when there is none. */
export function ProductImage({ image, fallbackAlt, sizes, priority = false, className }: ProductImageProps) {
  if (!image) {
    return (
      <div className={cn("flex size-full items-center justify-center bg-muted text-muted-foreground", className)}>
        <ImageIcon className="size-8" aria-hidden />
        <span className="sr-only">No image for {fallbackAlt}</span>
      </div>
    );
  }
  return (
    <Image
      src={image.url}
      alt={image.alt || fallbackAlt}
      fill
      sizes={sizes}
      preload={priority}
      unoptimized={!canOptimiseImage(image.url)}
      className={cn("object-cover", className)}
    />
  );
}
