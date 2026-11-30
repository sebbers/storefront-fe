import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { DateRange } from "@/lib/admin/date-range";

import { DateRangePicker } from "./date-range-picker";

const TODAY = "2026-11-29";

function Harness({ onChange }: { onChange: (r: DateRange) => void }) {
  const [range, setRange] = useState<DateRange>({ from: "2026-10-31", to: TODAY });
  return (
    <DateRangePicker
      value={range}
      today={TODAY}
      onChange={(r) => {
        setRange(r);
        onChange(r);
      }}
    />
  );
}

describe("DateRangePicker", () => {
  it("shows the matching preset and applies a new preset at once", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const preset = screen.getByLabelText("Range");
    expect(preset).toHaveValue("30d");

    await userEvent.selectOptions(preset, "7d");
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-11-23", to: TODAY });
    expect(screen.getByLabelText("From")).toHaveValue("2026-11-23");
  });

  it("applies a valid custom range with the button and shows it as Custom", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const from = screen.getByLabelText("From");
    await userEvent.clear(from);
    await userEvent.type(from, "2026-11-10");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-11-10", to: TODAY });
    expect(screen.getByLabelText("Range")).toHaveValue("");
  });

  it("refuses a start after the end, next to the start field", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const from = screen.getByLabelText("From");
    await userEvent.clear(from);
    await userEvent.type(from, "2026-12-05");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("The start date must be on or before the end date");
    expect(from).toHaveAttribute("aria-invalid", "true");
    expect(from).toHaveAccessibleDescription("The start date must be on or before the end date");
  });

  it("refuses a range over 366 days", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const from = screen.getByLabelText("From");
    await userEvent.clear(from);
    await userEvent.type(from, "2025-01-01");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("at most 366 days");
  });
});
