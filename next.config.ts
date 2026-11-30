import type { NextConfig } from "next";

// Where FastAPI runs. The browser only ever talks to this Next app; /api/* is proxied,
// so the session cookie is same-origin and there is no CORS.
const API_URL = process.env.API_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  // A self-contained server (.next/standalone) for the Fly Docker image.
  output: "standalone",
  cacheComponents: true,
  experimental: {
    // forbidden() (requireAdmin) and its forbidden.tsx page.
    authInterrupts: true,
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Seed and demo product images.
    remotePatterns: [{ protocol: "https", hostname: "picsum.photos" }, { protocol: "https", hostname: "fastly.picsum.photos" }],
  },
  // Fallback only. This destination is fixed at `next build` time; src/proxy.ts forwards every
  // /api/* request to process.env.API_URL at runtime, so the image doesn't need API_URL to build.
  rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
