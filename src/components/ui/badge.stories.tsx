import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "./badge";

const meta = { title: "UI/Badge", component: Badge, args: { children: "Paid" } } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OrderStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge variant="success">Paid</Badge>
      <Badge variant="warning">Past due</Badge>
      <Badge variant="info">Trialing</Badge>
      <Badge variant="secondary">Pending</Badge>
      <Badge variant="destructive">Failed</Badge>
      <Badge variant="outline">Refunded</Badge>
      <Badge variant="highlight">New</Badge>
      <Badge>Default</Badge>
    </div>
  ),
};
