import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, testQueryClient } from "../../test/utils";

import { chunkEvents, flush, MAX_BATCH, resetAnalyticsForTests, track, useExperiment } from "./analytics";

const accepted = { accepted: 1, visitor_id: "v".repeat(22), visitor_minted: false };

describe("track / flush", () => {
  let fetchMock: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(async (_request: Request) => jsonResponse(accepted, 202));
    vi.stubGlobal("fetch", fetchMock);
    resetAnalyticsForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function sentBatches(): Promise<{ request: Request; body: { events: { name: string }[] } }[]> {
    return Promise.all(
      fetchMock.mock.calls.map(async ([request]) => ({ request, body: await request.clone().json() })),
    );
  }

  it("batches events and sends them after a short delay", async () => {
    track("product_view", { slug: "pro" });
    track("add_to_cart", { price_id: 3 });
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    const [batch] = await sentBatches();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(batch.request.method).toBe("POST");
    expect(new URL(batch.request.url).pathname).toBe("/api/v1/events/batch");
    expect(batch.request.headers.get("X-Requested-With")).toBe("storefront");
    expect(batch.body.events.map((e) => e.name)).toEqual(["product_view", "add_to_cart"]);
  });

  it("flushes immediately when the batch is full", async () => {
    for (let i = 0; i < MAX_BATCH; i++) track("page_view", { i });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it("flushes with keepalive when the page is hidden", async () => {
    track("checkout_started");
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [batch] = await sentBatches();
    expect(batch.request.keepalive).toBe(true);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("drops events whose properties are too large", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    track("page_view", { blob: "x".repeat(5000) });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it("never throws when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    track("signup");
    await expect(flush()).resolves.toBeUndefined();
  });
});

describe("chunkEvents", () => {
  it("caps batches at MAX_BATCH events", () => {
    const events = Array.from({ length: 120 }, () => ({ name: "page_view" as const, properties: {} }));
    expect(chunkEvents(events).map((c) => c.length)).toEqual([50, 50, 20]);
  });

  it("caps batches by size for keepalive", () => {
    const big = { name: "page_view" as const, properties: { blob: "x".repeat(3000) } };
    const chunks = chunkEvents(Array.from({ length: 10 }, () => big), 10_000);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(JSON.stringify(chunk).length).toBeLessThanOrEqual(10_000 + chunk.length);
  });
});

describe("useExperiment", () => {
  afterEach(() => vi.unstubAllGlobals());

  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>;
  }

  it("is undefined while loading, then the assigned variant", async () => {
    const fetchMock = vi.fn(async (_request: Request) =>
      jsonResponse({ experiment_key: "pricing-page", variant: "annual", recorded: true, visitor_id: "v".repeat(22), visitor_minted: false }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useExperiment("pricing-page"), { wrapper });
    expect(result.current.variant).toBeUndefined();
    await waitFor(() => expect(result.current.variant).toBe("annual"));
    const request = fetchMock.mock.calls[0][0];
    expect(new URL(request.url).pathname).toBe("/api/v1/experiments/pricing-page/assignment");
  });

  it("is null on error so callers render the control", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: { code: "experiment_not_found", message: "Experiment not found", field: null } }, 404)),
    );
    const { result } = renderHook(() => useExperiment("nope"), { wrapper });
    await waitFor(() => expect(result.current.variant).toBeNull());
  });
});
