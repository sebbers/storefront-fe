import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlusIcon } from "lucide-react";

import { Button } from "./button";
import { PageHeader } from "./page-header";

const meta = { title: "UI/PageHeader", component: PageHeader, args: { title: "Products" } } satisfies Meta<typeof PageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    description: "Everything in the catalog, including drafts.",
    actions: (
      <Button>
        <PlusIcon data-icon="inline-start" /> New product
      </Button>
    ),
  },
};
export const WithEyebrow: Story = { args: { title: "Order SF-1001", eyebrow: "← Orders" } };
