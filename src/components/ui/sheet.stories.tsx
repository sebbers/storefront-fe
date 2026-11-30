import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";

const meta = { title: "UI/Sheet", component: Sheet } satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Right: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>View payload</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>payment_intent.succeeded</SheetTitle>
          <SheetDescription>Received Nov 29, 2026, 3:04 PM</SheetDescription>
        </SheetHeader>
        <pre className="mx-4 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">{JSON.stringify({ id: "evt_123", amount: 4900 }, null, 2)}</pre>
      </SheetContent>
    </Sheet>
  ),
};
