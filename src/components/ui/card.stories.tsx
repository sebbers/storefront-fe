import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";
import { Price } from "./money";

const meta = { title: "UI/Card", component: Card } satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Product: Story = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Tillset Pro</CardTitle>
        <CardDescription>Everything in Basic, plus priority support.</CardDescription>
      </CardHeader>
      <CardContent>
        <Price showDetails price={{ amount_cents: 1200, currency: "USD", kind: "recurring", interval: "month", interval_count: 1, trial_days: 14 }} />
      </CardContent>
      <CardFooter>
        <Button className="w-full">Start free trial</Button>
      </CardFooter>
    </Card>
  ),
};
