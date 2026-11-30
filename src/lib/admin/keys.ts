/**
 * Query keys for the admin console. Every key starts with "admin", so
 * `invalidateQueries({ queryKey: adminKeys.all })` refreshes the whole console, and each area
 * has its own prefix (`adminKeys.orders.all`) for mutations that only touch that area.
 */
export const adminKeys = {
  all: ["admin"] as const,
  metrics: (from: string, to: string) => ["admin", "metrics", from, to] as const,
  products: {
    all: ["admin", "products"] as const,
    list: (filters: object) => ["admin", "products", "list", filters] as const,
    detail: (id: number) => ["admin", "products", "detail", id] as const,
    keyStats: (id: number) => ["admin", "products", "detail", id, "license-keys"] as const,
  },
  categories: ["admin", "categories"] as const,
  orders: {
    all: ["admin", "orders"] as const,
    list: (filters: object) => ["admin", "orders", "list", filters] as const,
    detail: (id: number) => ["admin", "orders", "detail", id] as const,
    refunds: (id: number) => ["admin", "orders", "detail", id, "refunds"] as const,
  },
  customers: {
    all: ["admin", "customers"] as const,
    list: (filters: object) => ["admin", "customers", "list", filters] as const,
    detail: (id: number) => ["admin", "customers", "detail", id] as const,
  },
  subscriptions: {
    all: ["admin", "subscriptions"] as const,
    list: (filters: object) => ["admin", "subscriptions", "list", filters] as const,
    detail: (id: number) => ["admin", "subscriptions", "detail", id] as const,
  },
  discounts: {
    all: ["admin", "discounts"] as const,
    list: (filters: object) => ["admin", "discounts", "list", filters] as const,
    redemptions: (id: number) => ["admin", "discounts", "redemptions", id] as const,
  },
  redeemCodes: {
    all: ["admin", "redeem-codes"] as const,
    list: (filters: object) => ["admin", "redeem-codes", "list", filters] as const,
  },
  tax: {
    all: ["admin", "tax"] as const,
    rates: (filters: object) => ["admin", "tax", "rates", filters] as const,
    lookups: (filters: object) => ["admin", "tax", "lookups", filters] as const,
    report: (from: string, to: string) => ["admin", "tax", "report", from, to] as const,
  },
  experiments: {
    all: ["admin", "experiments"] as const,
    list: (filters: object) => ["admin", "experiments", "list", filters] as const,
    detail: (id: number) => ["admin", "experiments", "detail", id] as const,
    results: (id: number) => ["admin", "experiments", "detail", id, "results"] as const,
  },
  ledger: {
    all: ["admin", "ledger"] as const,
    accounts: ["admin", "ledger", "accounts"] as const,
    trialBalance: (asOf: string | null) => ["admin", "ledger", "trial-balance", asOf] as const,
    transactions: (filters: object) => ["admin", "ledger", "transactions", filters] as const,
    reconciliations: (filters: object) => ["admin", "ledger", "reconciliations", filters] as const,
  },
  meters: {
    all: ["admin", "meters"] as const,
    list: (filters: object) => ["admin", "meters", "list", filters] as const,
  },
  invoices: {
    all: ["admin", "invoices"] as const,
    list: (filters: object) => ["admin", "invoices", "list", filters] as const,
    detail: (id: number) => ["admin", "invoices", "detail", id] as const,
  },
  webhooks: {
    all: ["admin", "webhooks"] as const,
    list: (filters: object) => ["admin", "webhooks", "list", filters] as const,
    detail: (id: number) => ["admin", "webhooks", "detail", id] as const,
  },
  jobs: {
    all: ["admin", "jobs"] as const,
    stats: ["admin", "jobs", "stats"] as const,
    list: (filters: object) => ["admin", "jobs", "list", filters] as const,
    detail: (id: number) => ["admin", "jobs", "detail", id] as const,
  },
  audit: (filters: object) => ["admin", "audit", filters] as const,
};
