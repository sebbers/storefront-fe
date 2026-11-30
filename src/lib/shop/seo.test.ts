import { describe, expect, it } from "vitest";

import { jsonLdString, plainTextSummary, productJsonLd, schemaPrice } from "./seo";
import { monthly, price } from "./test-fixtures";
import type { ProductDetail } from "./types";

const detail: ProductDetail = {
  id: 2,
  slug: "clipstack",
  name: "ClipStack",
  description: "# ClipStack\n\nClipboard **history** with [search](https://example.com).\n\n- Pinned snippets\n- Sync",
  category: { id: 1, slug: "desktop-apps", name: "Desktop Apps" },
  delivers_license_key: true,
  has_download: true,
  images: [{ id: 1, url: "https://picsum.photos/seed/clipstack/800/600", alt: "", position: 0 }],
  prices: [monthly(300), price({ id: 3, amount_cents: 1900 })],
};

describe("seo", () => {
  it("turns markdown into a plain summary", () => {
    expect(plainTextSummary(detail.description)).toBe("ClipStack Clipboard history with search. Pinned snippets Sync");
    const long = plainTextSummary("word ".repeat(100), 40);
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith("…")).toBe(true);
  });

  it("writes prices as exact decimal strings", () => {
    expect(schemaPrice({ amount_cents: 1900, currency: "USD" })).toBe("19.00");
    expect(schemaPrice({ amount_cents: 5, currency: "USD" })).toBe("0.05");
    expect(schemaPrice({ amount_cents: 500, currency: "JPY" })).toBe("500");
  });

  it("builds Product JSON-LD with one Offer per price", () => {
    const ld = productJsonLd(detail) as { offers: Record<string, unknown>[] } & Record<string, unknown>;
    expect(ld["@type"]).toBe("Product");
    expect(ld.url).toBe("https://tillset.com/p/clipstack");
    expect(ld.image).toEqual(["https://picsum.photos/seed/clipstack/800/600"]);
    expect(ld.offers.map((o) => o.price)).toEqual(["19.00", "3.00"]);
    expect(ld.offers[1].priceSpecification).toMatchObject({ unitCode: "MON", billingDuration: 1 });
  });

  it("escapes < so the JSON can't close its script tag", () => {
    expect(jsonLdString({ name: "</script><script>alert(1)</script>" })).not.toContain("<");
  });
});
