import type { MetadataRoute } from "next";

import { getCategories, getProducts } from "@/lib/shop/catalog";
import { absoluteUrl, categoryPath, productPath } from "@/lib/shop/seo";

/**
 * Every active product and every category with products, from the same cached catalog reads as
 * the pages (so it refreshes on the same schedule). If the API can't be reached, the static
 * pages are still listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Sequential: a failed read switches to request-time rendering, which must not cut off the other.
  const categories = await getCategories();
  const products = await getProducts();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/pricing"), changeFrequency: "weekly", priority: 0.8 },
  ];
  if (categories.ok) {
    for (const category of categories.data) {
      if (category.product_count > 0) {
        entries.push({ url: absoluteUrl(categoryPath(category.slug)), changeFrequency: "daily", priority: 0.7 });
      }
    }
  }
  if (products.ok) {
    for (const product of products.data) {
      entries.push({
        url: absoluteUrl(productPath(product.slug)),
        changeFrequency: "weekly",
        priority: 0.6,
        ...(product.image ? { images: [product.image.url] } : {}),
      });
    }
  }
  return entries;
}
