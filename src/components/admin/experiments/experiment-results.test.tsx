import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, renderWithQuery } from "../../../../test/utils";

import { ExperimentResults } from "./experiment-results";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const experiment = {
  id: 1,
  key: "pricing_page",
  description: "Annual first",
  variants: [
    { key: "control", weight: 50 },
    { key: "annual_first", weight: 50 },
  ],
  control: "control",
  status: "running",
  started_at: "2026-11-01T00:00:00Z",
  stopped_at: null,
  created_at: "2026-11-01T00:00:00Z",
};

const results = {
  experiment,
  method: "Two-proportion z-test",
  warnings: ["Sample ratio mismatch: p < 0.001"],
  sample_ratio: { expected_visitors: [1000, 1000], chi_square: 20.5, degrees_of_freedom: 1, p_value: 0.00001, mismatch: true },
  variants: [
    { key: "control", weight: 50, is_control: true, visitors: 1100, conversions: 55, conversion_rate: 0.05, revenue_cents: 550000, revenue_per_visitor_cents: 500, currency: "USD", comparison: null, warnings: [] },
    {
      key: "annual_first",
      weight: 50,
      is_control: false,
      visitors: 900,
      conversions: 63,
      conversion_rate: 0.07,
      revenue_cents: 720000,
      revenue_per_visitor_cents: 800,
      currency: "USD",
      comparison: { diff: 0.02, relative_lift: 0.4, z: 1.9, p_value: 0.0421, ci_low: 0.001, ci_high: 0.039, significant: true },
      warnings: [],
    },
  ],
};

describe("ExperimentResults", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(results)));
  });

  it("shows per-variant conversion, revenue per visitor, difference, interval and p-value", async () => {
    renderWithQuery(<ExperimentResults experimentId={1} />);
    const table = await screen.findByRole("table", { name: "Results by variant" });
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("control");
    expect(rows[1]).toHaveTextContent("5.00%");
    expect(rows[1]).toHaveTextContent("$5.00");
    expect(rows[2]).toHaveTextContent("7.00%");
    expect(rows[2]).toHaveTextContent("$8.00");
    expect(rows[2]).toHaveTextContent("+2.00 pp");
    expect(rows[2]).toHaveTextContent("40.0% relative");
    expect(rows[2]).toHaveTextContent("+0.10 pp to +3.90 pp");
    expect(rows[2]).toHaveTextContent("0.042");
    expect(rows[2]).toHaveTextContent("Significant");
  });

  it("warns about a sample ratio mismatch once", async () => {
    renderWithQuery(<ExperimentResults experimentId={1} />);
    const alert = await screen.findByText("Sample ratio mismatch");
    expect(alert.closest("[role=alert]")).toHaveTextContent("p < 0.001");
    expect(screen.queryByText("Sample ratio mismatch: p < 0.001")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stop pricing_page" })).toBeInTheDocument();
  });
});
