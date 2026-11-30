import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/shop/seo";

/** Crawl the catalog; keep per-visitor and signed-in pages out of the index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/account", "/admin", "/cart", "/checkout", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
