import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetAnalyticsForTests } from "@/lib/analytics";
import { cart, cartItem, monthly, product, yearly } from "@/lib/shop/test-fixtures";

import { jsonResponse, renderWithQuery } from "../../../test/utils";

import { PricingView } from "./pricing-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const plans = [
  product({ id: 1, slug: "clipstack", name: "ClipStack", prices: [monthly(300, { trial_days: 14 }), yearly(2900, { trial_days: 14 })] }),
  product({ id: 2, slug: "pdf-render-api", name: "PDF Render API", prices: [monthly(1900, { id: 20 }), yearly(19000, { id: 21 })] }),
];

function assignment(variant: string) {
  return { experiment_key: "pricing_page", variant, recorded: true, visitor_id: "v".repeat(22), visitor_minted: false };
}

function stubApi(variant: string | null) {
  const fetchMock = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (path === "/api/v1/experiments/pricing_page/assignment") {
      return variant ? jsonResponse(assignment(variant)) : jsonResponse({ error: { code: "not_found", message: "No such experiment" } }, 404);
    }
    if (path === "/api/v1/cart/items") return jsonResponse(cart({ items: [cartItem({ price_id: 11 })] }));
    if (path === "/api/v1/events/batch") return jsonResponse({ accepted: 1 }, 202);
    throw new Error(`unexpected ${path}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function eventsSent(fetchMock: ReturnType<typeof stubApi>) {
  const batches = fetchMock.mock.calls.filter(([r]) => new URL(r.url).pathname === "/api/v1/events/batch");
  const bodies = await Promise.all(batches.map(([r]) => r.clone().json() as Promise<{ events: { name: string; properties: Record<string, unknown> }[] }>));
  return bodies.flatMap((b) => b.events);
}

function toggleOrder() {
  return within(screen.getByTestId("interval-toggle"))
    .getAllByRole("radio")
    .map((radio) => (radio as HTMLInputElement).value);
}

describe("<PricingView /> runs the pricing_page experiment", () => {
  beforeEach(() => resetAnalyticsForTests());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("control: monthly first and selected, no savings line", async () => {
    stubApi("control");
    renderWithQuery(<PricingView products={plans} />);
    await screen.findByTestId("interval-toggle");
    expect(toggleOrder()).toEqual(["month", "year"]);
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    const prices = screen.getAllByTestId("plan-price");
    expect(prices[0]).toHaveTextContent("$3.00/mo");
    expect(prices[1]).toHaveTextContent("$19.00/mo");
    expect(screen.queryByTestId("plan-savings")).not.toBeInTheDocument();
  });

  it("annual_first: yearly first and selected, with the savings", async () => {
    stubApi("annual_first");
    renderWithQuery(<PricingView products={plans} />);
    await screen.findByTestId("interval-toggle");
    expect(toggleOrder()).toEqual(["year", "month"]);
    expect(screen.getByRole("radio", { name: /Yearly/ })).toBeChecked();
    const prices = screen.getAllByTestId("plan-price");
    expect(prices[0]).toHaveTextContent("$29.00/yr");
    expect(prices[0]).toHaveTextContent("Save $7.00 a year (19%) vs monthly");
    expect(prices[1]).toHaveTextContent("Save $38.00 a year (16%) vs monthly");
    expect(screen.getByText("Save up to 19%")).toBeInTheDocument();
  });

  it("shows a skeleton while the assignment loads, and the control if it fails (not counted in the experiment)", async () => {
    const fetchMock = stubApi(null);
    renderWithQuery(<PricingView products={plans} />);
    expect(screen.getByLabelText("Loading plans")).toBeInTheDocument();
    await screen.findByTestId("interval-toggle");
    expect(toggleOrder()).toEqual(["month", "year"]);
    await userEvent.click(screen.getAllByRole("button", { name: "Start free trial" })[0]);
    await vi.waitFor(async () => {
      const events = await eventsSent(fetchMock);
      expect(events.map((e) => e.name)).toEqual(["pricing_view", "add_to_cart"]);
    }, { timeout: 4000 });
    for (const event of await eventsSent(fetchMock)) {
      expect(event.properties.variant).toBeNull();
      expect(event.properties).not.toHaveProperty("experiment");
    }
  });

  it("an unknown variant renders the control and is not counted under any arm", async () => {
    const fetchMock = stubApi("something_new");
    renderWithQuery(<PricingView products={plans} />);
    await screen.findByTestId("interval-toggle");
    expect(toggleOrder()).toEqual(["month", "year"]);
    await vi.waitFor(async () => {
      expect((await eventsSent(fetchMock)).map((e) => e.name)).toEqual(["pricing_view"]);
    }, { timeout: 4000 });
    const [view] = await eventsSent(fetchMock);
    expect(view.properties.variant).toBeNull();
    expect(view.properties).not.toHaveProperty("experiment");
  });

  it("tracks pricing_view and add_to_cart with the variant", async () => {
    const fetchMock = stubApi("annual_first");
    renderWithQuery(<PricingView products={plans} />);
    await screen.findByTestId("interval-toggle");
    await userEvent.click(screen.getAllByRole("button", { name: "Start free trial" })[0]);
    await vi.waitFor(async () => {
      const events = await eventsSent(fetchMock);
      expect(events.map((e) => e.name)).toEqual(["pricing_view", "add_to_cart"]);
    }, { timeout: 4000 });
    const [view, add] = await eventsSent(fetchMock);
    expect(view.properties).toMatchObject({ variant: "annual_first", experiment: "pricing_page" });
    expect(add.properties).toMatchObject({ variant: "annual_first", price_id: 11, source: "pricing_page", interval: "year" });
  });

  it("has an empty state", () => {
    stubApi("control");
    renderWithQuery(<PricingView products={[]} />);
    expect(screen.getByText("No subscription plans right now")).toBeInTheDocument();
  });
});
