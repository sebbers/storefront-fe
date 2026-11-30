import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { Badge } from "./badge";
import { Money } from "./money";
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "./table";

/** The plain table primitives. For sorting, skeleton rows and "Load more", see UI/Data table. */
const meta = { title: "UI/Table", component: Table } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

const lines = [
  { product: "Tillset Pro license", qty: 1, cents: 4900, status: "paid" },
  { product: "Extra seat", qty: 3, cents: 1500, status: "paid" },
  { product: "Priority support", qty: 1, cents: 2900, status: "refunded" },
] as const;

export const Default: Story = {
  render: () => (
    <Table>
      <TableCaption>Order SF-1001</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Product</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => (
          <TableRow key={line.product}>
            <TableCell className="font-medium">{line.product}</TableCell>
            <TableCell className="text-right">{line.qty}</TableCell>
            <TableCell>
              <Badge variant={line.status === "paid" ? "success" : "outline"}>{line.status === "paid" ? "Paid" : "Refunded"}</Badge>
            </TableCell>
            <TableCell className="text-right">
              <Money cents={line.cents * line.qty} currency="USD" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={3}>Total</TableCell>
          <TableCell className="text-right">
            <Money cents={lines.reduce((sum, line) => sum + line.cents * line.qty, 0)} currency="USD" />
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  ),
};

export const Selected: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Customer</TableHead>
          <TableHead>Email</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Ada Lovelace</TableCell>
          <TableCell>ada@example.com</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell>Grace Hopper</TableCell>
          <TableCell>grace@example.com</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
