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

import { AdminGate } from "@/components/admin/admin-gate";
import { PageSkeleton, RequireUser } from "@/components/layout/require-user";
import { SideNav, type NavItem } from "@/components/layout/side-nav";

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
 * Admin console: gated by the proxy (session cookie), RequireUser (a valid session), AdminGate
 * (the admin role; customers get a 403 page) and again by the API on every call. Each page
 * repeats the AdminGate check, since layouts don't re-render on client navigation. Wider than
 * the store pages: tables need the room.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="grid w-full flex-1 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b bg-sidebar px-4 py-3 text-sidebar-foreground lg:border-r lg:border-b-0 lg:py-6">
        <p className="mb-2 hidden px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase lg:block">Admin</p>
        <div className="lg:sticky lg:top-20">
          <SideNav label="Admin" items={ADMIN_NAV} />
        </div>
      </aside>
      <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <Suspense fallback={<PageSkeleton />}>
          <RequireUser>
            <AdminGate>{children}</AdminGate>
          </RequireUser>
        </Suspense>
      </div>
    </div>
  );
}
