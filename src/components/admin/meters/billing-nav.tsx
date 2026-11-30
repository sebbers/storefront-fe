import Link from "next/link";

import { cn } from "@/lib/utils";

/** Meters and invoices share one side-nav entry; this switches between them. */
export function BillingNav({ current }: { current: "meters" | "invoices" }) {
  const item = (key: "meters" | "invoices", href: string, label: string) => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={cn(
        "rounded-md px-3 py-1 text-sm font-medium",
        current === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Usage billing" className="mb-4 inline-flex gap-1 rounded-lg bg-muted p-1">
      {item("meters", "/admin/meters", "Meters")}
      {item("invoices", "/admin/invoices", "Invoices")}
    </nav>
  );
}
