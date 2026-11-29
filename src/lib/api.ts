import createClient from "openapi-fetch";

import type { paths } from "@sebbers/storefront-contracts";

/**
 * The only way the frontend calls the backend. Types come from storefront-contracts, which is
 * generated from the API's OpenAPI schema: bump that dependency after an API change, and
 * TypeScript flags every caller that broke.
 */
export const api = createClient<paths>({
  baseUrl: "",
  credentials: "same-origin",
  headers: { "X-Requested-With": "storefront" },
});
