/**
 * URLs, descriptions and structured data for the indexable catalog pages. Pure: used by
 * generateMetadata, sitemap.ts and the product page's JSON-LD.
 */

import { SITE_NAME, SITE_URL } from "@/lib/constants";
import { centsToDecimalString, currencyDigits } from "@/lib/money";
import { sortPrices } from "@/lib/shop/pricing";
import type { CatalogPrice, ProductDetail } from "@/lib/shop/types";

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

export const productPath = (slug: string) => `/p/${encodeURIComponent(slug)}`;
export const categoryPath = (slug: string) => `/c/${encodeURIComponent(slug)}`;

/**
 * Markdown to a one-paragraph plain-text summary for <meta name="description">: drops headings
 * markers, emphasis, links (keeping their text), code fences and list bullets, then cuts at a
 * word boundary.
 */
export function plainTextSummary(markdown: string, maxLength = 160): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

/** "29.00" for schema.org: an exact decimal string from integer cents (never a float). */
export function schemaPrice(price: Pick<CatalogPrice, "amount_cents" | "currency">): string {
  return centsToDecimalString(price.amount_cents, currencyDigits(price.currency));
}

function offerFor(product: ProductDetail, price: CatalogPrice) {
  const offer: Record<string, unknown> = {
    "@type": "Offer",
    price: schemaPrice(price),
    priceCurrency: price.currency.toUpperCase(),
    availability: "https://schema.org/InStock",
    url: absoluteUrl(productPath(product.slug)),
    seller: { "@type": "Organization", name: SITE_NAME },
  };
  if (price.kind === "recurring" && price.interval) {
    offer.priceSpecification = {
      "@type": "UnitPriceSpecification",
      price: schemaPrice(price),
      priceCurrency: price.currency.toUpperCase(),
      billingDuration: price.interval_count,
      unitCode: price.interval === "month" ? "MON" : "ANN",
    };
  }
  return offer;
}

/** schema.org Product with one Offer per active price. */
export function productJsonLd(product: ProductDetail): Record<string, unknown> {
  const prices = sortPrices(product.prices);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: plainTextSummary(product.description, 500),
    sku: product.slug,
    url: absoluteUrl(productPath(product.slug)),
    ...(product.images.length ? { image: product.images.map((img) => img.url) } : {}),
    ...(product.category ? { category: product.category.name } : {}),
    brand: { "@type": "Brand", name: SITE_NAME },
    ...(prices.length ? { offers: prices.map((price) => offerFor(product, price)) } : {}),
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so it can't close the tag. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
