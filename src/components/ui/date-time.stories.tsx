import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DateTime } from "./date-time";

const meta = { title: "UI/DateTime", component: DateTime, args: { value: "2026-11-29T15:04:00Z" } } satisfies Meta<typeof DateTime>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Formats: Story = {
  render: () => (
    <dl className="grid w-fit grid-cols-2 gap-x-6 gap-y-1 text-sm">
      <dt>date</dt><dd><DateTime value="2026-11-29T15:04:00Z" /></dd>
      <dt>datetime</dt><dd><DateTime value="2026-11-29T15:04:00Z" format="datetime" /></dd>
      <dt>month</dt><dd><DateTime value="2026-11-29" format="month" /></dd>
      <dt>plain date</dt><dd><DateTime value="2026-12-29" /></dd>
      <dt>relative</dt><dd><DateTime value={new Date(Date.now() - 3 * 86400_000).toISOString()} format="relative" /></dd>
      <dt>missing</dt><dd><DateTime value={null} fallback="Never" /></dd>
    </dl>
  ),
};
