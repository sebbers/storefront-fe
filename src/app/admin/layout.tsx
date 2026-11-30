import {
  ActivityIcon,
  BookOpenIcon,
  CreditCardIcon,
  FlaskConicalIcon,
  GaugeIcon,
  LayoutDashboardIcon,
  PackageIcon,
  PercentIcon,
  ReceiptIcon,
  RepeatIcon,
  ScrollTextIcon,
  TicketIcon,
  UsersIcon,
  WebhookIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton, RequireUser } from "@/components/layout/require-user";
import { SideNav, type NavItem } from "@/components/layout/side-nav";
import { getCurrentUser } from "@/lib/auth-server";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Tillset" }, robots: { index: false } };

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: <LayoutDashboardIcon />, exact: true },
  { href: "/admin/products", label: "Products", icon: <PackageIcon /> },
  { href: "/admin/orders", label: "Orders", icon: <ReceiptIcon /> },
  { href: "/admin/customers", label: "Customers", icon: <UsersIcon /> },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: <RepeatIcon /> },
  { href: "/admin/discounts", label: "Discounts", icon: <PercentIcon /> },
  { href: "/admin/redeem-codes", label: "Redeem codes", icon: <TicketIcon /> },
  { href: "/admin/tax", label: "Tax", icon: <CreditCardIcon /> },
  { href: "/admin/experiments", label: "Experiments", icon: <FlaskConicalIcon /> },
  { href: "/admin/ledger", label: "Ledger", icon: <BookOpenIcon /> },
  { href: "/admin/meters", label: "Meters & invoices", icon: <GaugeIcon /> },
  { href: "/admin/webhooks", label: "Webhooks", icon: <WebhookIcon /> },
  { href: "/admin/jobs", label: "Jobs", icon: <ActivityIcon /> },
  { href: "/admin/audit", label: "Audit log", icon: <ScrollTextIcon /> },
];

/**
 * Admin console: gated by the proxy (session cookie), RequireUser (a valid session), and the
 * admin role check every page makes with <AdminPage> (customers get a 403 page; it lives in the
 * page, not here, because layouts don't re-render on client navigation and a layout that drops
 * its children breaks Next's instant-navigation checks). The API enforces the role on every call
 * as well. The side nav is admin-only too (<AdminNav>): a customer who opens /admin sees the 403
 * page without a menu of pages they can't use. Wider than the store pages: tables need the room.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="grid w-full flex-1 grid-cols-[minmax(0,1fr)] lg:has-[>aside]:grid-cols-[15rem_minmax(0,1fr)]">
      {/* No fallback: until the role is known nothing admin-specific renders, so a customer never
          sees an (empty) admin sidebar. */}
      <Suspense fallback={null}>
        <AdminNav />
      </Suspense>
      <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <Suspense fallback={<PageSkeleton />}>
          <RequireUser>{children}</RequireUser>
        </Suspense>
      </div>
    </div>
  );
}

function NavShell({ children }: { children?: React.ReactNode }) {
  return (
    <aside className="min-w-0 border-b bg-sidebar px-4 py-3 text-sidebar-foreground lg:border-r lg:border-b-0 lg:py-6">
      <p className="mb-2 hidden px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase lg:block">Admin</p>
      <div className="lg:sticky lg:top-20">{children}</div>
    </aside>
  );
}

/**
 * The nav, for admins only. A role doesn't change between client navigations, so the layout
 * not re-rendering is fine here (unlike the page-level 403). Signed out: nothing; the page's
 * gate redirects to login. Without the <aside> the grid collapses to one column (has-[>aside]).
 */
async function AdminNav() {
  let role: string | null;
  try {
    role = (await getCurrentUser())?.role ?? null;
  } catch {
    // The API is down: show the nav and let the page render its own error state.
    role = "admin";
  }
  if (role !== "admin") return null;
  return (
    <NavShell>
      <SideNav label="Admin" items={ADMIN_NAV} />
    </NavShell>
  );
}
