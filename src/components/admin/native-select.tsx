import { ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type SelectOption = { value: string; label: string };

type NativeSelectProps = Omit<React.ComponentProps<"select">, "children"> & {
  options: readonly SelectOption[];
  /** Adds a first option with value "" (e.g. "All statuses"). */
  placeholder?: string;
};

/**
 * A styled native <select>. Filters and small forms use it: it is keyboard and screen-reader
 * friendly everywhere, works with a <label htmlFor>, and is trivial to test.
 */
export function NativeSelect({ options, placeholder, className, ...props }: NativeSelectProps) {
  return (
    <div className={cn("relative inline-flex", className)}>
      <select
        data-slot="native-select"
        className="h-8 w-full appearance-none rounded-lg border border-input bg-transparent py-1 pr-8 pl-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground"
        {...props}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </div>
  );
}

/** Options from a list of API enum values: ["paid", "past_due"] -> Paid, Past due. */
export function enumOptions(values: readonly string[]): SelectOption[] {
  return values.map((value) => {
    const text = value.replace(/_/g, " ");
    return { value, label: text.charAt(0).toUpperCase() + text.slice(1) };
  });
}
