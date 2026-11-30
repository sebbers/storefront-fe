import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { Checkbox } from "./checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "./field";
import { Input } from "./input";

/**
 * Layout primitives for one form control: label, description, error. Forms normally use
 * <FormField> / <TextField> (UI/Form), which wire these to react-hook-form and API errors.
 */
const meta = { title: "UI/Field", component: Field } satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Field className="max-w-sm">
      <FieldLabel htmlFor="field-email">Email</FieldLabel>
      <Input id="field-email" type="email" aria-describedby="field-email-description" placeholder="ada@example.com" />
      <FieldDescription id="field-email-description">We&apos;ll send the receipt and license key here.</FieldDescription>
    </Field>
  ),
};

export const WithError: Story = {
  render: () => (
    <Field className="max-w-sm" data-invalid>
      <FieldLabel htmlFor="field-code">Discount code</FieldLabel>
      <Input id="field-code" defaultValue="OLD10" aria-invalid aria-describedby="field-code-error" />
      <FieldError id="field-code-error" errors={[{ message: "This code has expired" }]} />
    </Field>
  ),
};

export const Horizontal: Story = {
  render: () => (
    <Field orientation="horizontal" className="max-w-sm">
      <Checkbox id="field-terms" />
      <FieldContent>
        <FieldLabel htmlFor="field-terms">Email me about product updates</FieldLabel>
        <FieldDescription>At most one email a month.</FieldDescription>
      </FieldContent>
    </Field>
  ),
};

export const FieldSetAndGroup: Story = {
  render: () => (
    <FieldSet className="max-w-sm">
      <FieldLegend>Billing address</FieldLegend>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="field-line1">Address</FieldLabel>
          <Input id="field-line1" autoComplete="address-line1" />
        </Field>
        <FieldSeparator>Optional</FieldSeparator>
        <Field>
          <FieldLabel htmlFor="field-vat">VAT number</FieldLabel>
          <Input id="field-vat" />
        </Field>
      </FieldGroup>
    </FieldSet>
  ),
};
