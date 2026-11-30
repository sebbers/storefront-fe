import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { toast } from "sonner";

import { Button } from "./button";
import { Toaster } from "./sonner";

const meta = { title: "UI/Toast", component: Toaster } satisfies Meta<typeof Toaster>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The Toaster is mounted once in the root providers (and in Storybook's preview). */
export const Kinds: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => toast.success("Added to cart")}>Success</Button>
      <Button variant="outline" onClick={() => toast.error("Couldn't apply the code")}>Error</Button>
      <Button variant="outline" onClick={() => toast("Subscription resumed", { description: "Next charge Dec 29" })}>Default</Button>
      <Button variant="outline" onClick={() => toast.promise(new Promise((r) => setTimeout(r, 1500)), { loading: "Refunding…", success: "Refunded", error: "Refund failed" })}>
        Promise
      </Button>
    </div>
  ),
};
