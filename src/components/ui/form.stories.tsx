import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import * as z from "zod";

import { ApiError } from "@/lib/errors";

import { Checkbox } from "./checkbox";
import { Form, FormField, FormRootError, SubmitButton, TextField, useZodForm } from "./form";

const meta = { title: "UI/Form", component: Form } satisfies Meta<typeof Form>;
export default meta;
type Story = StoryObj<typeof meta>;

const schema = z.object({
  email: z.email("Enter a valid email"),
  code: z.string().min(1, "Enter a code"),
  updates: z.boolean(),
});

/**
 * Submit with code "EXPIRED" to see an API field error land under the code input, or "LIMIT"
 * for a form-level error. Leave fields empty for zod's messages.
 */
function RedeemForm() {
  const form = useZodForm(schema, { defaultValues: { email: "", code: "", updates: false } });
  return (
    <Form
      form={form}
      className="max-w-sm"
      apiErrors={{ fields: ["email", "code"] }}
      onSubmit={async (values) => {
        await new Promise((r) => setTimeout(r, 600));
        if (values.code === "EXPIRED") throw new ApiError({ code: "code_expired", message: "This code has expired", field: "code" }, 400);
        if (values.code === "LIMIT") throw new ApiError({ code: "rate_limited", message: "Too many attempts. Try again in a minute" }, 429);
      }}
    >
      <FormRootError />
      <TextField name="email" label="Email" type="email" autoComplete="email" />
      <TextField name="code" label="Redeem code" description="16 characters, from your email or card." autoComplete="off" />
      <FormField
        name="updates"
        label="Email me product updates"
        orientation="horizontal"
        render={({ field, controlProps }) => (
          <Checkbox {...controlProps} checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
        )}
      />
      <SubmitButton pendingLabel="Redeeming…">Redeem</SubmitButton>
    </Form>
  );
}

export const WithApiErrors: Story = { args: {} as never, render: () => <RedeemForm /> };
