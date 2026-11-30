import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CreditCardIcon, LayoutGridIcon, PackageIcon, RepeatIcon } from "lucide-react";

import { SideNav } from "./side-nav";

const meta = {
  title: "Layout/SideNav",
  component: SideNav,
  args: {
    label: "Account",
    items: [
      { href: "/account", label: "Overview", icon: <LayoutGridIcon />, exact: true },
      { href: "/account/orders", label: "Orders", icon: <PackageIcon /> },
      { href: "/account/subscriptions", label: "Subscriptions", icon: <RepeatIcon /> },
      { href: "/account/payment-methods", label: "Payment methods", icon: <CreditCardIcon /> },
    ],
  },
  parameters: { nextjs: { navigation: { pathname: "/account/orders/SF-1001" } } },
  decorators: [(Story) => <div className="max-w-56"><Story /></div>],
} satisfies Meta<typeof SideNav>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
