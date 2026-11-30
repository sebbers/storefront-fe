import {
  CreditCardIcon,
  GaugeIcon,
  LayoutGridIcon,
  PackageIcon,
  RepeatIcon,
  SettingsIcon,
  TicketIcon,
} from "lucide-react";
import { Suspense } from "react";

import { PageSkeleton, RequireUser } from "@/components/layout/require-user";
import { SideNav, type NavItem } from "@/components/layout/side-nav";

const ACCOUNT_NAV: NavItem[] = [
  { href: "/account", label: "Overview", icon: <LayoutGridIcon />, exact: true },
  { href: "/account/orders", label: "Orders", icon: <PackageIcon /> },
  { href: "/account/subscriptions", label: "Subscriptions", icon: <RepeatIcon /> },
  { href: "/account/payment-methods", label: "Payment methods", icon: <CreditCardIcon /> },
  { href: "/account/usage", label: "Usage", icon: <GaugeIcon /> },
  { href: "/account/redeem", label: "Redeem", icon: <TicketIcon /> },
  { href: "/account/settings", label: "Settings", icon: <SettingsIcon /> },
];

/**
 * Signed-in area. The proxy already sent visitors without a session cookie to /login; here
 * RequireUser checks the session is valid. The side nav renders immediately; pages stream in.
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:py-10">
      {/* min-w-0: on phones the nav scrolls sideways inside its row instead of widening the page. */}
      <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <SideNav label="Account" items={ACCOUNT_NAV} />
      </aside>
      <div className="min-w-0">
        <Suspense fallback={<PageSkeleton />}>
          <RequireUser>{children}</RequireUser>
        </Suspense>
      </div>
    </div>
  );
}
