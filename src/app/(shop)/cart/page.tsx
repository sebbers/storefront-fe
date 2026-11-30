import type { Metadata } from "next";

import { CartView } from "@/components/shop/cart-view";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Cart",
  robots: { index: false },
  alternates: { canonical: "/cart" },
};

/** The cart is per visitor: a static shell, the contents load in the browser. */
export default function CartPage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Your cart" />
      <CartView />
    </div>
  );
}
