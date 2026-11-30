import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CopyableCode, CopyButton } from "./copy-button";

const meta = { title: "UI/CopyButton", component: CopyButton, args: { value: "TSET-4F2A-9C1B-77DE", label: "Copy license key" } } satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const IconOnly: Story = {};
export const WithLabel: Story = { args: { showLabel: true, variant: "outline" } };
export const LicenseKey: Story = { render: () => <CopyableCode className="max-w-sm" value="TSET-4F2A-9C1B-77DE" label="Copy license key" /> };
