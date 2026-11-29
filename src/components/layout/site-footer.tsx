import Link from "next/link";

import { Wordmark } from "@/components/brand/logo";

const FOOTER_LINKS = [
  { href: "/", label: "Shop" },
  { href: "/account", label: "Account" },
  { href: "/account/redeem", label: "Redeem a code" },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t bg-muted/30">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="flex max-w-xs flex-col gap-2">
          <Wordmark />
          <p className="text-sm text-muted-foreground">Software, subscriptions and usage-based plans, delivered instantly.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-muted-foreground hover:text-foreground">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted-foreground sm:px-6">© Tillset · tillset.com</p>
      </div>
    </footer>
  );
}
