"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon, Loader2Icon } from "lucide-react";
import { useId } from "react";
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  useFormState,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form";
import type * as z from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { applyApiError, mountedFieldNames, type ApplyApiErrorOptions } from "@/lib/errors";
import { cn } from "@/lib/utils";

/**
 * Forms: react-hook-form + zod, with API errors shown where they belong.
 *
 *   const schema = z.object({ email: z.email("Enter a valid email"), password: z.string().min(1, "Required") });
 *   const form = useZodForm(schema, { defaultValues: { email: "", password: "" } });
 *   <Form form={form} onSubmit={async (values) => unwrap(await api.POST("/api/v1/auth/login", { body: values }))}>
 *     <FormRootError />
 *     <TextField name="email" label="Email" type="email" autoComplete="email" />
 *     <TextField name="password" label="Password" type="password" autoComplete="current-password" />
 *     <SubmitButton>Log in</SubmitButton>
 *   </Form>
 *
 * If onSubmit throws (e.g. an ApiError from unwrap), <Form> calls applyApiError: an error with
 * `field: "email"` appears under the email input and focuses it; anything else appears in
 * <FormRootError />. Labels, aria-invalid and aria-describedby are wired for every field.
 */

/** useForm with a zod resolver. Input and output types come from the schema. */
export function useZodForm<TSchema extends z.ZodType<FieldValues, FieldValues>>(
  schema: TSchema,
  options: Omit<UseFormProps<z.input<TSchema>, unknown, z.output<TSchema>>, "resolver"> = {},
): UseFormReturn<z.input<TSchema>, unknown, z.output<TSchema>> {
  return useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    ...options,
  });
}

type FormProps<TInput extends FieldValues, TOutput> = Omit<React.ComponentProps<"form">, "onSubmit"> & {
  form: UseFormReturn<TInput, unknown, TOutput>;
  /** Throw to report failure; ApiErrors are mapped onto fields. */
  onSubmit: (values: TOutput) => unknown;
  /** Which API `field` values map to which inputs (see applyApiError). `fields` defaults to the rendered fields. */
  apiErrors?: ApplyApiErrorOptions<TInput>;
};

export function Form<TInput extends FieldValues, TOutput>({
  form,
  onSubmit,
  apiErrors,
  children,
  className,
  ...props
}: FormProps<TInput, TOutput>) {
  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      // Without an explicit list, only fields actually rendered count; an error naming anything
      // else (a 422 path like "items.0.price_id") goes to <FormRootError /> instead of vanishing.
      applyApiError(error, form.setError, {
        ...apiErrors,
        fields: apiErrors?.fields ?? mountedFieldNames(form.control),
      });
    }
  });
  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={handleSubmit} className={cn("flex flex-col gap-5", className)} {...props}>
        {children}
      </form>
    </FormProvider>
  );
}

export interface FormControlProps {
  id: string;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
}

type FormFieldProps<TInput extends FieldValues, TName extends FieldPath<TInput>> = {
  name: TName;
  label: React.ReactNode;
  description?: React.ReactNode;
  /** Visually hide the label (it is still read by screen readers). */
  hideLabel?: boolean;
  /** "horizontal" for checkboxes and switches (control, then label). */
  orientation?: "vertical" | "horizontal";
  className?: string;
  render: (args: {
    field: ControllerRenderProps<TInput, TName>;
    fieldState: ControllerFieldState;
    /** Spread onto the control: id, aria-invalid, aria-describedby. */
    controlProps: FormControlProps;
  }) => React.ReactNode;
};

/** One labelled field with its description and error. Use `render` for any control. */
export function FormField<TInput extends FieldValues, TName extends FieldPath<TInput>>({
  name,
  label,
  description,
  hideLabel = false,
  orientation = "vertical",
  className,
  render,
}: FormFieldProps<TInput, TName>) {
  const { control } = useFormContext<TInput>();
  const id = useId();
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const invalid = fieldState.invalid;
        const describedBy = [description ? descriptionId : null, invalid ? errorId : null].filter(Boolean).join(" ") || undefined;
        const controlProps: FormControlProps = { id, "aria-invalid": invalid || undefined, "aria-describedby": describedBy };
        const labelNode = (
          <FieldLabel htmlFor={id} className={cn(hideLabel && "sr-only")}>
            {label}
          </FieldLabel>
        );
        return (
          <Field data-invalid={invalid || undefined} orientation={orientation} className={className}>
            {orientation === "horizontal" ? (
              <>
                {render({ field, fieldState, controlProps })}
                {labelNode}
              </>
            ) : (
              <>
                {labelNode}
                {render({ field, fieldState, controlProps })}
              </>
            )}
            {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
            {invalid ? <FieldError id={errorId} errors={[fieldState.error]} /> : null}
          </Field>
        );
      }}
    />
  );
}

type TextFieldProps<TInput extends FieldValues, TName extends FieldPath<TInput>> = Omit<
  FormFieldProps<TInput, TName>,
  "render" | "orientation"
> &
  Omit<React.ComponentProps<typeof Input>, "name" | "id" | "value" | "defaultValue" | "onChange" | "onBlur">;

/** The common case: a labelled <Input> bound to a form field. */
export function TextField<TInput extends FieldValues, TName extends FieldPath<TInput>>({
  name,
  label,
  description,
  hideLabel,
  className,
  ...inputProps
}: TextFieldProps<TInput, TName>) {
  return (
    <FormField<TInput, TName>
      name={name}
      label={label}
      description={description}
      hideLabel={hideLabel}
      className={className}
      render={({ field, controlProps }) => (
        <Input {...inputProps} {...field} value={field.value ?? ""} {...controlProps} />
      )}
    />
  );
}

/** The form-level error (an API error with no matching field, a network failure). */
export function FormRootError({ className }: { className?: string }) {
  const { errors } = useFormState();
  const message = (errors.root?.server as { message?: string } | undefined)?.message;
  if (!message) return null;
  return (
    <Alert variant="destructive" className={className}>
      <CircleAlertIcon aria-hidden />
      <AlertDescription className="text-destructive">{message}</AlertDescription>
    </Alert>
  );
}

/** Submit button that disables itself and shows a spinner while the form submits. */
export function SubmitButton({
  children,
  pendingLabel,
  className,
  disabled,
  ...props
}: React.ComponentProps<typeof Button> & { pendingLabel?: React.ReactNode }) {
  const { isSubmitting } = useFormState();
  return (
    <Button {...props} type="submit" disabled={isSubmitting || disabled} aria-busy={isSubmitting || undefined} className={className}>
      {isSubmitting ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      {isSubmitting && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
