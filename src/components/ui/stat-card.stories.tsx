import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ActivityIcon, RepeatIcon, TrendingDownIcon } from "lucide-react";

import { Money } from "./money";
import { StatCard } from "./stat-card";

const meta = { title: "UI/StatCard", component: StatCard, args: { label: "MRR", value: "$12,480.00" } } satisfies Meta<typeof StatCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Dashboard: Story = {
  render: () => (
    <div className="grid gap-4 sm:grid-cols-3">
      <StatCard label="MRR" icon={<ActivityIcon />} value={<Money cents={1248000} currency="USD" />} delta={{ label: "+8.2%", direction: "up", good: true }} hint="vs. last 30 days" />
      <StatCard label="Active subscriptions" icon={<RepeatIcon />} value="312" hint="18 trialing" />
      <StatCard label="Churn" icon={<TrendingDownIcon />} value="2.1%" delta={{ label: "+0.4 pts", direction: "up", good: false }} />
    </div>
  ),
};
export const Loading: Story = { args: { loading: true } };
