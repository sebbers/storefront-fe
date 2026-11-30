"use client";

import { ShoppingCartIcon } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/lib/cart";
import { cartBlocker, cartHasTrial } from "@/lib/shop/cart-display";
import type { CartOut } from "@/lib/shop/types";
import { useHydrated } from "@/lib/shop/use-hydrated";
import { cn } from "@/lib/utils";

import { CartLine } from "./cart-line";
import { DiscountForm } from "./discount-form";
import { OrderSummaryRows } from "./order-summary";

/** /cart: lines, quantities, discount code and totals. */
export function CartView() {
  const cart = useCart();
  const hydrated = useHydrated();

  if (!hydrated || cart.isPending) return <CartSkeleton />;
  if (cart.isError) {
    return <ErrorState title="Your cart didn't load" error={cart.error} onRetry={() => cart.refetch()} isRetrying={cart.isFetching} />;
  }
  if (!cart.data.items.length) {
    return (
      <EmptyState
        icon={<ShoppingCartIcon aria-hidden />}
        title="Your cart is empty"
        description="Software, templates, courses and subscriptions: find something you like and add it here."
        action={
          <Link href="/" className={buttonVariants()}>
            Browse products
          </Link>
        }
      />
    );
  }
  return <CartContents cart={cart.data} />;
}

function CartContents({ cart }: { cart: CartOut }) {
  const blocker = cartBlocker(cart);
  const hasTrial = cartHasTrial(cart);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="cart-items">
        <h2 id="cart-items" className="sr-only">
          Items
        </h2>
        <ul className="divide-y border-y">
          {cart.items.map((item) => (
            <CartLine key={item.id} item={item} currency={cart.currency} />
          ))}
        </ul>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-muted-foreground hover:text-foreground hover:underline">
          Continue shopping
        </Link>
      </section>

      <section aria-labelledby="cart-summary" className="h-fit lg:sticky lg:top-20">
        <Card>
          <CardHeader>
            <CardTitle id="cart-summary">Summary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <DiscountForm cart={cart} />
            <OrderSummaryRows totals={cart} currency={cart.currency} hasTrial={hasTrial} />
            {hasTrial ? (
              <p className="text-xs text-muted-foreground">
                Free trials cost nothing today. Each one bills at its regular price when the trial ends, unless you cancel before
                then from your account.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">Tax is calculated at checkout from your billing address.</p>
            {blocker ? (
              <>
                <Button size="lg" className="h-10" disabled>
                  Check out
                </Button>
                <p role="status" className="text-sm text-destructive">
                  {blocker}
                </p>
              </>
            ) : (
              <Link href="/checkout" className={cn(buttonVariants({ size: "lg" }), "h-10")}>
                Check out
              </Link>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function CartSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]" aria-busy="true" aria-label="Loading your cart">
      <div className="flex flex-col divide-y border-y">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 py-5">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
