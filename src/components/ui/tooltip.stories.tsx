import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InfoIcon } from "lucide-react";

import { Button } from "./button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const meta = { title: "UI/Tooltip", component: Tooltip } satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="p-10">
      <Tooltip>
        <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label="What is MRR?" />}>
          <InfoIcon />
        </TooltipTrigger>
        <TooltipContent>Monthly recurring revenue at list price</TooltipContent>
      </Tooltip>
    </div>
  ),
};
