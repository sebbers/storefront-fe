"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  /** A lucide icon element, e.g. <PackageIcon />. */
  icon?: React.ReactNode;
  /** Match only this exact path (for an index like /account or /admin). */
  exact?: boolean;
}

export function isActive(item: NavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

type SideNavProps = {
  items: NavItem[];
  /** Accessible name of the <nav>, e.g. "Account". */
  label: string;
  className?: string;
};

/**
 * Vertical section navigation for the account and admin layouts. Horizontal and scrollable on
 * small screens. Highlights the current section via usePathname, which (with Cache Components)
 * suspends on dynamic routes, so the list first renders without a highlight inside a Suspense
 * fallback and the layout stays prerenderable.
 */
export function SideNav({ items, label, className }: SideNavProps) {
  return (
    <nav aria-label={label} className={className}>
      <Suspense fallback={<SideNavList items={items} pathname={null} />}>
        <SideNavWithPathname items={items} />
      </Suspense>
    </nav>
  );
}

function SideNavWithPathname({ items }: { items: NavItem[] }) {
  return <SideNavList items={items} pathname={usePathname()} />;
}

function SideNavList({ items, pathname }: { items: NavItem[]; pathname: string | null }) {
  return (
    <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
      {items.map((item) => {
        const active = isActive(item, pathname);
        return (
          <li key={item.href} className="shrink-0">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
                active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
              )}
            >
              {item.icon}
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
