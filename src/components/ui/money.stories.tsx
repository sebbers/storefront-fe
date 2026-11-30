import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Money, Price } from "./money";

const meta = { title: "UI/Money", component: Money, args: { cents: 4900, currency: "USD" } } satisfies Meta<typeof Money>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Amount: Story = {};
export const Currencies: Story = {
  render: () => (
    <dl className="grid w-fit grid-cols-2 gap-x-6 gap-y-1 text-sm">
      <dt>USD</dt><dd><Money cents={129900} currency="USD" /></dd>
      <dt>EUR</dt><dd><Money cents={1999} currency="EUR" /></dd>
      <dt>JPY (no minor unit)</dt><dd><Money cents={1500} currency="JPY" /></dd>
      <dt>Refund</dt><dd><Money cents={-2500} currency="USD" /></dd>
      <dt>Compact</dt><dd><Money cents={123456700} currency="USD" notation="compact" /></dd>
    </dl>
  ),
};
export const Prices: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Price price={{ amount_cents: 4900, currency: "USD", kind: "one_time", interval: null, interval_count: 1 }} />
      <Price showDetails price={{ amount_cents: 1200, currency: "USD", kind: "recurring", interval: "month", interval_count: 1, trial_days: 14 }} />
      <Price showDetails price={{ amount_cents: 12000, currency: "USD", kind: "recurring", interval: "year", interval_count: 1, trial_days: 0 }} />
    </div>
  ),
};
