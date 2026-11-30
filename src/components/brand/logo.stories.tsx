import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LogoMark, Wordmark } from "./logo";

const meta = { title: "Brand/Logo", component: Wordmark } satisfies Meta<typeof Wordmark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WordmarkDefault: Story = { name: "Wordmark" };
export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-6">
      <LogoMark className="size-5" />
      <LogoMark />
      <LogoMark className="size-12" />
      <Wordmark className="text-3xl" markClassName="size-10" />
    </div>
  ),
};
export const Palette: Story = {
  render: () => (
    <div className="grid w-fit grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      {[
        ["bg-primary text-primary-foreground", "primary"],
        ["bg-highlight text-highlight-foreground", "highlight"],
        ["bg-brand text-brand-foreground", "brand"],
        ["bg-muted text-muted-foreground", "muted"],
        ["bg-success text-success-foreground", "success"],
        ["bg-warning text-warning-foreground", "warning"],
        ["bg-info text-info-foreground", "info"],
        ["bg-destructive text-destructive-foreground", "destructive"],
      ].map(([cls, name]) => (
        <div key={name} className={`flex h-16 w-32 items-end rounded-lg p-2 font-medium ${cls}`}>{name}</div>
      ))}
    </div>
  ),
};
