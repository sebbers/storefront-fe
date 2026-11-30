import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { newTierRow, validateTierRows, type TierRow } from "@/lib/admin/tiers";

import { TierEditor } from "./tier-editor";

function Harness({ initial, showErrors = false }: { initial: TierRow[]; showErrors?: boolean }) {
  const [rows, setRows] = useState(initial);
  const v = validateTierRows(rows);
  return (
    <>
      <TierEditor rows={rows} onChange={setRows} unit="calls" rowErrors={showErrors && !v.ok ? v.rowErrors : []} />
      <pre data-testid="tiers">{v.ok ? JSON.stringify(v.tiers) : "invalid"}</pre>
    </>
  );
}

describe("TierEditor", () => {
  it("derives each tier's start from the previous bound and marks the last as open-ended", () => {
    render(<Harness initial={[newTierRow("1000", "0"), newTierRow("", "0.02")]} />);
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("1");
    expect(rows[2]).toHaveTextContent("1,001");
    expect(screen.getByLabelText("Tier 2 up to")).toBeDisabled();
    expect(screen.getByLabelText("Tier 2 up to")).toHaveAttribute("placeholder", "and above");
  });

  it("adds tiers before the open-ended one and removes them", async () => {
    render(<Harness initial={[newTierRow("1000", "0"), newTierRow("", "0.01")]} />);
    await userEvent.click(screen.getByRole("button", { name: "Add tier" }));
    expect(screen.getByLabelText("Tier 2 up to")).toHaveValue("10000");
    expect(screen.getByLabelText("Tier 3 up to")).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Remove tier 1" }));
    expect(screen.getAllByLabelText(/up to$/)).toHaveLength(2);
    expect(screen.getByLabelText("Tier 1 up to")).toHaveValue("10000");
  });

  it("can't remove the only tier", () => {
    render(<Harness initial={[newTierRow("", "1")]} />);
    expect(screen.getByRole("button", { name: "Remove tier 1" })).toBeDisabled();
  });

  it("produces integer-cent tiers and previews a quantity's graduated price", async () => {
    render(<Harness initial={[newTierRow("1000", "0"), newTierRow("10000", "0.02"), newTierRow("", "0.01")]} />);
    expect(screen.getByTestId("tiers")).toHaveTextContent('[{"up_to":1000,"unit_cents":0},{"up_to":10000,"unit_cents":2},{"up_to":null,"unit_cents":1}]');

    const quantity = screen.getByLabelText("Preview: price for");
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "12500");
    expect(screen.getByRole("status")).toHaveTextContent("$205.00");
    expect(screen.getByText("1,001 – 10,000: 9,000 × $0.02")).toBeInTheDocument();
    expect(screen.getByText("10,001 +: 2,500 × $0.01")).toBeInTheDocument();
  });

  it("shows row errors next to the inputs and no preview while invalid", async () => {
    render(<Harness initial={[newTierRow("1000", "0"), newTierRow("", "0.01")]} showErrors />);
    const bound = screen.getByLabelText("Tier 1 up to");
    await userEvent.clear(bound);
    await userEvent.type(bound, "0");
    expect(bound).toHaveAttribute("aria-invalid", "true");
    expect(bound).toHaveAccessibleDescription("Enter a whole number of units above 0");
    expect(screen.getByText("Fix the tiers to see a preview.")).toBeInTheDocument();

    const price = screen.getByLabelText("Tier 2 price per unit");
    await userEvent.clear(price);
    await userEvent.type(price, "abc");
    expect(price).toHaveAccessibleDescription(/Enter an amount like 12.50/);
  });
});
