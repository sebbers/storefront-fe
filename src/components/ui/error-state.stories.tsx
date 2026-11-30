import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ApiError } from "@/lib/errors";

import { ErrorState } from "./error-state";

const meta = { title: "UI/ErrorState", component: ErrorState } satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { onRetry: () => {} } };
export const FromApiError: Story = {
  args: {
    error: new ApiError({ code: "http_503", message: "The service is unavailable. Try again shortly" }, 503, "7f6541a356bb4d06"),
    onRetry: () => {},
  },
};
export const Retrying: Story = { args: { onRetry: () => {}, isRetrying: true } };
