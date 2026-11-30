import * as z from "zod";

import type { Address } from "@/lib/shop/types";

/** Countries offered in the billing form (ISO 3166-1 alpha-2). The API taxes by country + region. */
export const COUNTRIES: { code: string; name: string }[] = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "IE", name: "Ireland" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "NL", name: "Netherlands" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "SE", name: "Sweden" },
  { code: "AU", name: "Australia" },
  { code: "NZ", name: "New Zealand" },
  { code: "JP", name: "Japan" },
  { code: "SG", name: "Singapore" },
];

/** Countries whose tax depends on the state/province, so the region is required. */
export const REGION_REQUIRED = new Set(["US", "CA", "AU"]);

export const addressSchema = z
  .object({
    line1: z.string().trim().min(1, "Enter your street address").max(200),
    line2: z.string().trim().max(200),
    city: z.string().trim().min(1, "Enter your city").max(100),
    region: z.string().trim().max(100),
    postal_code: z.string().trim().min(1, "Enter your postal code").max(20),
    country: z.string().trim().length(2, "Choose a country"),
  })
  .superRefine((value, ctx) => {
    if (REGION_REQUIRED.has(value.country.toUpperCase()) && !value.region) {
      ctx.addIssue({
        code: "custom",
        path: ["region"],
        message: value.country.toUpperCase() === "US" ? "Enter your state" : "Enter your state or province",
      });
    }
  });

export type AddressFormValues = z.input<typeof addressSchema>;

export const EMPTY_ADDRESS: AddressFormValues = { line1: "", line2: "", city: "", region: "", postal_code: "", country: "US" };

/** API error fields name the request body path; map them onto the form's inputs. */
export const ADDRESS_FIELD_MAP: Record<string, keyof AddressFormValues> = {
  "billing_address.line1": "line1",
  "billing_address.line2": "line2",
  "billing_address.city": "city",
  "billing_address.region": "region",
  "billing_address.postal_code": "postal_code",
  "billing_address.country": "country",
};

/** Enough of the address to ask for a tax quote: the country, plus the region where tax needs it. */
export function canQuote(address: Address): boolean {
  const country = (address.country ?? "").trim().toUpperCase();
  if (country.length !== 2) return false;
  return !REGION_REQUIRED.has(country) || !!(address.region ?? "").trim();
}

const DRAFT_KEY = "tillset:checkout-address";

/** The address typed so far, kept for this tab so a reload doesn't lose it (or the checkout attempt). */
export function loadAddressDraft(): AddressFormValues | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AddressFormValues>;
    return { ...EMPTY_ADDRESS, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === "string")) };
  } catch {
    return null;
  }
}

export function saveAddressDraft(address: AddressFormValues): void {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(address));
  } catch {
    // storage unavailable: nothing to do
  }
}

export function clearAddressDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
