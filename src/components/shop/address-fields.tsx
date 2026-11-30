"use client";

import { FormField, TextField } from "@/components/ui/form";
import { COUNTRIES, REGION_REQUIRED, type AddressFormValues } from "@/lib/shop/address";
import { cn } from "@/lib/utils";

/** Billing address inputs; render inside a <Form> whose values are AddressFormValues. */
export function AddressFields({ country, disabled = false }: { country: string; disabled?: boolean }) {
  const regionLabel = country === "US" ? "State" : country === "CA" ? "Province" : "State / region";
  const regionOptional = !REGION_REQUIRED.has(country);
  return (
    <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-6">
      <legend className="sr-only">Billing address</legend>
      <FormField<AddressFormValues, "country">
        name="country"
        label="Country"
        className="sm:col-span-6"
        render={({ field, controlProps }) => (
          <select
            {...controlProps}
            name={field.name}
            ref={field.ref}
            value={field.value}
            onChange={(e) => field.onChange(e.target.value)}
            onBlur={field.onBlur}
            autoComplete="country"
            className={cn(
              "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30",
            )}
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      />
      <TextField<AddressFormValues, "line1"> name="line1" label="Street address" autoComplete="address-line1" className="sm:col-span-6" />
      <TextField<AddressFormValues, "line2">
        name="line2"
        label="Apartment, suite, etc. (optional)"
        autoComplete="address-line2"
        className="sm:col-span-6"
      />
      <TextField<AddressFormValues, "city"> name="city" label="City" autoComplete="address-level2" className="sm:col-span-2" />
      <TextField<AddressFormValues, "region">
        name="region"
        label={regionOptional ? `${regionLabel} (optional)` : regionLabel}
        autoComplete="address-level1"
        placeholder={country === "US" ? "e.g. CA" : undefined}
        className="sm:col-span-2"
      />
      <TextField<AddressFormValues, "postal_code">
        name="postal_code"
        label={country === "US" ? "ZIP code" : "Postal code"}
        autoComplete="postal-code"
        className="sm:col-span-2"
      />
    </fieldset>
  );
}
