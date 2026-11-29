import Link from "next/link";

import { Wordmark } from "@/components/brand/logo";

import { AccountMenu, CartButton, MobileNav, ThemeToggle } from "./header-actions";
import type { NavItem } from "./side-nav";

/** Top-level store navigation. Ask the foundation owner before adding items: it's shared. */
export const MAIN_NAV: NavItem[] = [
  { href: "/", label: "Shop", exact: true },
  { href: "/account/redeem", label: "Redeem a code" },
];

/**
 * The site header: wordmark, main nav, theme, cart and account. Static markup (prerendered);
 * the cart count and the account menu load in the browser.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:ring-3 focus:ring-ring/50"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <MobileNav items={MAIN_NAV} />
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="Tillset home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 md:flex">
          {MAIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <CartButton />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
