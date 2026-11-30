"use client";

import { useId, useState } from "react";

import { NativeSelect } from "@/components/admin/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_RANGE_DAYS,
  RANGE_PRESETS,
  matchPreset,
  presetRange,
  validateRange,
  type DateRange,
  type RangePreset,
} from "@/lib/admin/date-range";
import { cn } from "@/lib/utils";

type DateRangePickerProps = {
  value: DateRange;
  onChange: (range: DateRange) => void;
  /** Today's UTC date: presets end here, and the inputs can't go past it. */
  today: string;
  maxDays?: number;
  className?: string;
};

/**
 * A preset menu ("Last 30 days") plus a custom from/to pair. Presets apply at once; a custom
 * range applies with the button, after the same checks the API makes (start ≤ end, at most
 * `maxDays` days), shown next to the field at fault.
 */
export function DateRangePicker({ value, onChange, today, maxDays = MAX_RANGE_DAYS, className }: DateRangePickerProps) {
  const id = useId();
  const [draft, setDraft] = useState<DateRange>(value);
  const [submitted, setSubmitted] = useState(false);
  const [lastValue, setLastValue] = useState(value);
  if (lastValue.from !== value.from || lastValue.to !== value.to) {
    // The range changed from outside (a preset): show it in the inputs.
    setLastValue(value);
    setDraft(value);
    setSubmitted(false);
  }

  const preset = matchPreset(value, today);
  const error = validateRange(draft, maxDays);
  const showError = submitted && error;
  const dirty = draft.from !== value.from || draft.to !== value.to;

  function apply(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!error) onChange(draft);
  }

  return (
    <form onSubmit={apply} className={cn("flex flex-wrap items-end gap-3", className)} aria-label="Date range" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-preset`} className="text-xs text-muted-foreground">
          Range
        </Label>
        <NativeSelect
          id={`${id}-preset`}
          value={preset ?? ""}
          onChange={(e) => {
            if (e.target.value) onChange(presetRange(e.target.value as RangePreset, today));
          }}
          options={RANGE_PRESETS}
          placeholder={preset ? undefined : "Custom"}
          className="w-40"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-from`} className="text-xs text-muted-foreground">
          From
        </Label>
        <Input
          id={`${id}-from`}
          type="date"
          value={draft.from}
          max={today}
          onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
          aria-invalid={showError && error.field === "from" ? true : undefined}
          aria-describedby={showError && error.field === "from" ? `${id}-error` : undefined}
          className="w-40"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-to`} className="text-xs text-muted-foreground">
          To
        </Label>
        <Input
          id={`${id}-to`}
          type="date"
          value={draft.to}
          max={today}
          onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
          aria-invalid={showError && error.field === "to" ? true : undefined}
          aria-describedby={showError && error.field === "to" ? `${id}-error` : undefined}
          className="w-40"
        />
      </div>
      <Button type="submit" variant="outline" disabled={!dirty}>
        Apply
      </Button>
      {showError ? (
        <p id={`${id}-error`} role="alert" className="basis-full text-sm text-destructive">
          {error.message}
        </p>
      ) : null}
    </form>
  );
}
