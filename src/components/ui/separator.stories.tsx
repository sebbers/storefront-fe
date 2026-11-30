import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { Separator } from "./separator";

const meta = { title: "UI/Separator", component: Separator } satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-3">
      <div>
        <p className="text-sm font-medium">Tillset Pro</p>
        <p className="text-sm text-muted-foreground">Lifetime license, 3 activations</p>
      </div>
      <Separator />
      <p className="text-sm text-muted-foreground">Delivered by email with your license key.</p>
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-5 items-center gap-3 text-sm">
      <span>Orders</span>
      <Separator orientation="vertical" />
      <span>Subscriptions</span>
      <Separator orientation="vertical" />
      <span>Usage</span>
    </div>
  ),
};
