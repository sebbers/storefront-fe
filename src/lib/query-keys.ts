/**
 * Query keys shared across tracks. Keys owned by one area live with that area
 * (src/lib/shop, src/lib/account, src/lib/admin) but must start with that area's prefix
 * ("shop", "account", "admin") so `invalidateQueries({ queryKey: ["account"] })` works.
 *
 * Shared keys, and who must invalidate them:
 * - me:   login, logout, register, profile/email changes.
 * - cart: anything that adds/removes/changes cart items or the discount; login (guest cart merges).
 */
export const queryKeys = {
  me: ["me"] as const,
  cart: ["cart"] as const,
  experiment: (key: string) => ["experiment", key] as const,
};
