import * as z from "zod";

import { parseMoneyInput } from "@/lib/admin/money-input";

/** A money input (major units, as typed) that parses to integer cents, or a field error. */
export function moneyField(currency = "USD", options: { min?: number } = {}) {
  return z.string().transform((value, ctx) => {
    const parsed = parseMoneyInput(value, currency);
    if (!parsed.ok) {
      ctx.addIssue({ code: "custom", message: parsed.message });
      return z.NEVER;
    }
    if (options.min !== undefined && parsed.cents < options.min) {
      ctx.addIssue({ code: "custom", message: "The amount must be more than 0" });
      return z.NEVER;
    }
    return parsed.cents;
  });
}

/** A whole-number input within [min, max]; empty becomes null when `optional`. */
export function intField(min: number, max: number, label = "Enter a whole number") {
  return z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `${label} from ${min} to ${max.toLocaleString("en-US")}`)
    .transform(Number);
}

export function optionalIntField(min: number, max: number, label = "Enter a whole number") {
  return z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), `${label} from ${min} to ${max.toLocaleString("en-US")}`)
    .transform((v) => (v === "" ? null : Number(v)));
}
