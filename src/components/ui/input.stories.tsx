import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "./input";
import { Label } from "./label";

const meta = { title: "UI/Input", component: Input, args: { placeholder: "you@example.com" } } satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="flex max-w-sm flex-col gap-2">
      <Label htmlFor="email">Email</Label>
      <Input id="email" type="email" {...args} />
    </div>
  ),
};
export const Invalid: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-2">
      <Label htmlFor="code">Discount code</Label>
      <Input id="code" defaultValue="OLD10" aria-invalid />
    </div>
  ),
};
export const Disabled: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-2">
      <Label htmlFor="d">Order number</Label>
      <Input id="d" disabled defaultValue="SF-1001" />
    </div>
  ),
};
