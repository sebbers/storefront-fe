import Link from "next/link";

import { categoryPath } from "@/lib/shop/seo";
import type { Category } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

/** Category pills. Categories with no active products are hidden. `current` marks the active one. */
export function CategoryNav({ categories, current, label = "Categories" }: { categories: Category[]; current?: string; label?: string }) {
  const visible = categories.filter((c) => c.product_count > 0);
  if (!visible.length) return null;
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {visible.map((category) => {
          const active = category.slug === current;
          return (
            <li key={category.id}>
              <Link
                href={categoryPath(category.slug)}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {category.name}
                <span className={cn("text-xs tabular-nums", active ? "text-primary-foreground/75" : "text-muted-foreground")}>
                  {category.product_count}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
