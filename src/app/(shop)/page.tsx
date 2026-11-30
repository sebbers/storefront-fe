import { PackageIcon } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";

/** Placeholder home: the storefront track replaces this with featured products and categories. */
export default function HomePage() {
  return (
    <div className="flex flex-col gap-10">
      <section className="overflow-hidden rounded-2xl bg-brand px-6 py-14 text-brand-foreground sm:px-12 sm:py-20">
        <p className="mb-3 inline-flex rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-highlight-foreground">
          Instant delivery
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold sm:text-5xl">Software, subscriptions and usage-based plans.</h1>
        <p className="mt-4 max-w-xl text-base text-white/75 sm:text-lg">
          License keys the moment you pay, subscriptions with free trials, and plans that bill for what you use.
        </p>
      </section>
      <EmptyState icon={<PackageIcon aria-hidden />} title="The catalog is coming soon" description="Featured products and categories will appear here." />
    </div>
  );
}
