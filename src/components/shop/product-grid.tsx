import { PackageIcon } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import type { ProductSummary } from "@/lib/shop/types";

import { ProductCard } from "./product-card";

/** Products in a responsive grid, or an empty state. The first row's images load eagerly. */
export function ProductGrid({
  products,
  emptyTitle = "No products here yet",
  emptyDescription,
  emptyAction,
  eagerCount = 4,
}: {
  products: ProductSummary[];
  emptyTitle?: string;
  emptyDescription?: React.ReactNode;
  emptyAction?: React.ReactNode;
  eagerCount?: number;
}) {
  if (!products.length) {
    return <EmptyState icon={<PackageIcon aria-hidden />} title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((product, index) => (
        <li key={product.id} className="flex">
          <ProductCard product={product} priority={index < eagerCount} />
        </li>
      ))}
    </ul>
  );
}
