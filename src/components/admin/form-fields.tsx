"use client";

import type { FieldPath, FieldValues } from "react-hook-form";

import { NativeSelect, type SelectOption } from "@/components/admin/native-select";
import { FormField } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Form controls the kit's <Form> doesn't ship (it has TextField): a native select, a textarea and
 * a checkbox, each labelled and wired to field errors through <FormField>.
 */

type Common<TInput extends FieldValues, TName extends FieldPath<TInput>> = {
  name: TName;
  label: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  readOnly?: boolean;
};

export function SelectField<TInput extends FieldValues, TName extends FieldPath<TInput>>({
  options,
  placeholder,
  ...props
}: Common<TInput, TName> & { options: readonly SelectOption[]; placeholder?: string }) {
  return (
    <FormField<TInput, TName>
      name={props.name}
      label={props.label}
      description={props.description}
      className={props.className}
      render={({ field, controlProps }) => (
        <NativeSelect
          {...controlProps}
          name={field.name}
          value={field.value ?? ""}
          onChange={(e) => field.onChange(e.target.value)}
          onBlur={field.onBlur}
          ref={field.ref}
          disabled={props.disabled}
          options={options}
          placeholder={placeholder}
          className="w-full"
        />
      )}
    />
  );
}

export function TextareaField<TInput extends FieldValues, TName extends FieldPath<TInput>>({
  rows = 4,
  ...props
}: Common<TInput, TName> & { rows?: number; placeholder?: string; mono?: boolean }) {
  return (
    <FormField<TInput, TName>
      name={props.name}
      label={props.label}
      description={props.description}
      className={props.className}
      render={({ field, controlProps }) => (
        <Textarea
          {...field}
          {...controlProps}
          value={field.value ?? ""}
          rows={rows}
          placeholder={props.placeholder}
          disabled={props.disabled}
          readOnly={props.readOnly}
          className={cn(props.mono && "font-mono text-xs")}
        />
      )}
    />
  );
}

export function CheckboxField<TInput extends FieldValues, TName extends FieldPath<TInput>>(props: Common<TInput, TName>) {
  return (
    <FormField<TInput, TName>
      name={props.name}
      label={props.label}
      description={props.description}
      className={props.className}
      orientation="horizontal"
      render={({ field, controlProps }) => (
        <input
          {...controlProps}
          type="checkbox"
          name={field.name}
          ref={field.ref}
          checked={!!field.value}
          onChange={(e) => field.onChange(e.target.checked)}
          onBlur={field.onBlur}
          disabled={props.disabled}
          className="size-4 shrink-0 accent-primary"
        />
      )}
    />
  );
}
