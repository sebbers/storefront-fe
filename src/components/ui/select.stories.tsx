import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Label } from "./label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const meta = { title: "UI/Select", component: Select } satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

const statuses = [
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "refunded", label: "Refunded" },
];

export const Default: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      <Label id="status-label">Status</Label>
      <Select items={statuses} defaultValue="paid">
        <SelectTrigger aria-labelledby="status-label" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statuses.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  ),
};
