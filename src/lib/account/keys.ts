/** Query keys for the account area. All start with "account" so one invalidate clears them. */
export const accountKeys = {
  all: ["account"] as const,
  publicConfig: ["account", "public-config"] as const,
  orders: ["account", "orders"] as const,
  recentOrders: ["account", "orders", "recent"] as const,
  order: (number: string) => ["account", "orders", "detail", number] as const,
  subscriptions: ["account", "subscriptions"] as const,
  paymentMethods: ["account", "payment-methods"] as const,
  usage: ["account", "usage"] as const,
  invoices: ["account", "invoices"] as const,
  sessions: ["account", "sessions"] as const,
  verifyEmail: (token: string) => ["account", "verify-email", token] as const,
};
