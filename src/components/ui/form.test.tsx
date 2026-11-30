import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";

import { toApiError } from "@/lib/errors";

import { jsonResponse } from "../../../test/utils";

import { Form, FormRootError, SubmitButton, TextField, useZodForm } from "./form";

const schema = z.object({
  email: z.email("Enter a valid email"),
  code: z.string().min(1, "Enter a code"),
});

function TestForm({ onSubmit }: { onSubmit: (values: z.output<typeof schema>) => unknown }) {
  const form = useZodForm(schema, { defaultValues: { email: "", code: "" } });
  return (
    <Form form={form} onSubmit={onSubmit} apiErrors={{ fields: ["email", "code"], fieldMap: { discount_code: "code" } }}>
      <FormRootError />
      <TextField name="email" label="Email" type="email" description="We'll send the receipt here." />
      <TextField name="code" label="Discount code" />
      <SubmitButton pendingLabel="Applying…">Apply</SubmitButton>
    </Form>
  );
}

const apiError = (code: string, message: string, field: string | null, status = 400) =>
  toApiError({ error: { code, message, field } }, jsonResponse({}, status));

describe("Form", () => {
  it("labels inputs and links descriptions", () => {
    render(<TestForm onSubmit={vi.fn()} />);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAccessibleDescription("We'll send the receipt here.");
  });

  it("shows zod errors next to the field and doesn't submit", async () => {
    const onSubmit = vi.fn();
    render(<TestForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
    expect(screen.getByText("Enter a code")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("puts an API field error under the matching input and focuses it", async () => {
    const onSubmit = vi.fn(async () => {
      throw apiError("discount_expired", "This code has expired", "discount_code");
    });
    render(<TestForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Discount code"), "OLD10");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("This code has expired")).toBeInTheDocument();
    const code = screen.getByLabelText("Discount code");
    expect(code).toHaveAttribute("aria-invalid", "true");
    expect(code).toHaveAccessibleDescription("This code has expired");
    expect(code).toHaveFocus();
    expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com", code: "OLD10" });
  });

  it("shows field-less API errors at the top of the form", async () => {
    render(
      <TestForm
        onSubmit={async () => {
          throw apiError("rate_limited", "Too many attempts. Try again in a minute", null, 429);
        }}
      />,
    );
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Discount code"), "X");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it("disables the submit button while submitting", async () => {
    let resolve: () => void = () => {};
    render(<TestForm onSubmit={() => new Promise<void>((r) => (resolve = r))} />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Discount code"), "X");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    const button = await screen.findByRole("button", { name: "Applying…" });
    expect(button).toBeDisabled();
    resolve();
    expect(await screen.findByRole("button", { name: "Apply" })).toBeEnabled();
  });

  describe("without apiErrors.fields", () => {
    function BareForm({ onSubmit }: { onSubmit: () => unknown }) {
      const form = useZodForm(schema, { defaultValues: { email: "", code: "" } });
      return (
        <Form form={form} onSubmit={onSubmit}>
          <FormRootError />
          <TextField name="email" label="Email" type="email" />
          <TextField name="code" label="Discount code" />
          <SubmitButton>Apply</SubmitButton>
        </Form>
      );
    }

    async function submit() {
      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.type(screen.getByLabelText("Discount code"), "X");
      await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    }

    it("still puts an error for a rendered field under that field", async () => {
      render(<BareForm onSubmit={async () => Promise.reject(apiError("email_taken", "That email is taken", "email"))} />);
      await submit();
      expect(await screen.findByText("That email is taken")).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("That email is taken");
      expect(screen.getAllByText("That email is taken")).toHaveLength(1); // not duplicated at the top
    });

    it.each(["items.0.price_id", "price_id"])("shows an error for an unrendered field (%s) at the top", async (field) => {
      render(<BareForm onSubmit={async () => Promise.reject(apiError("invalid", "That price is not available", field, 422))} />);
      await submit();
      expect(await screen.findByRole("alert")).toHaveTextContent("That price is not available");
    });
  });
});
