"use client";

import { Loader2Icon, ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { useAddToCart } from "@/lib/shop/cart";
import { sortPrices } from "@/lib/shop/pricing";
import type { CatalogPrice } from "@/lib/shop/types";
import { cn } from "@/lib/utils";

import { PriceOptions } from "./price-options";

/** The product page's buy box: price options, then "Add to cart". */
export function ProductPurchase({ productName, prices }: { productName: string; prices: CatalogPrice[] }) {
  const sorted = sortPrices(prices);
  const [priceId, setPriceId] = useState<number | null>(sorted[0]?.id ?? null);
  const add = useAddToCart();
  const router = useRouter();

  if (!sorted.length) {
    return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">This product isn&apos;t for sale right now.</p>;
  }

  async function onAdd() {
    if (priceId === null) return;
    try {
      await add.mutateAsync({ priceId });
      toast.success(`${productName} is in your cart`, {
        action: { label: "View cart", onClick: () => router.push("/cart") },
      });
    } catch {
      // shown below via add.error
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PriceOptions
        prices={sorted}
        value={priceId}
        onChange={setPriceId}
        legend={sorted.length > 1 ? "Choose an option" : "Price"}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="h-11 flex-1 text-base" onClick={onAdd} disabled={add.isPending || priceId === null}>
          {add.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <ShoppingCartIcon aria-hidden />}
          {add.isPending ? "Adding…" : "Add to cart"}
        </Button>
        {add.isSuccess ? (
          <Link href="/cart" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11")}>
            Go to cart
          </Link>
        ) : null}
      </div>
      {add.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(add.error)}
        </p>
      ) : null}
    </div>
  );
}
