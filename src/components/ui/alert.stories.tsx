import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "./alert";

const meta = { title: "UI/Alert", component: Alert } satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-3">
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>Your last payment failed</AlertTitle>
        <AlertDescription>Update your card to keep Tillset Pro active.</AlertDescription>
      </Alert>
      <Alert variant="success">
        <CircleCheckIcon />
        <AlertTitle>Code redeemed</AlertTitle>
        <AlertDescription>Your license key is in Orders.</AlertDescription>
      </Alert>
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>Check your inbox</AlertTitle>
        <AlertDescription>We sent a verification link to your new email.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <TriangleAlertIcon />
        <AlertTitle>Checkout failed</AlertTitle>
        <AlertDescription>Your card was declined.</AlertDescription>
      </Alert>
    </div>
  ),
};
