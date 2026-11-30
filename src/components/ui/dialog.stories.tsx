import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

const meta = { title: "UI/Dialog", component: Dialog } satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Refund: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Refund…</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund order SF-1001</DialogTitle>
          <DialogDescription>Up to $49.00 can be refunded.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">Amount (USD)</Label>
          <Input id="amount" inputMode="decimal" defaultValue="49.00" />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive">Refund</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};
