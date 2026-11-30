import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PackageIcon } from "lucide-react";

import { Button } from "./button";
import { EmptyState } from "./empty-state";

const meta = {
  title: "UI/EmptyState",
  component: EmptyState,
  args: { title: "No orders yet", description: "When you buy something it shows up here, with its license keys." },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = { args: { icon: <PackageIcon />, action: <Button>Browse products</Button> } };
