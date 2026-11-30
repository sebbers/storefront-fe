import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Buy a one-time product in demo mode (payment_provider "fake"): product page -> add to cart ->
 * cart -> checkout (login required) -> billing address with a live tax quote -> "Pay
 * successfully" -> the completion page polls the order -> receipt with the license key.
 *
 * Needs the full stack: storefront-api running with the fake provider (ENV=dev, seeded catalog,
 * GET /config/public and the /dev/fake-payments routes) behind this app.
 *
 *   BASE_URL=http://localhost:3101 npx playwright test e2e/shop-buy.spec.ts
 *
 * BASE_URL (or E2E_BASE_URL, which playwright.config.ts reads) points at an already running
 * web app; otherwise the config's webServer starts one.
 */

const BASE_URL = process.env.BASE_URL ?? process.env.E2E_BASE_URL;
if (BASE_URL) test.use({ baseURL: BASE_URL });

const CSRF = { "X-Requested-With": "storefront" };

interface CatalogProduct {
  slug: string;
  name: string;
  delivers_license_key: boolean;
  prices: { kind: string; amount_cents: number }[];
}

/** A seeded product sold only as a one-time purchase, that delivers a license key (e.g. TidyDesk). */
async function pickOneTimeProduct(request: APIRequestContext): Promise<CatalogProduct> {
  const response = await request.get("/api/v1/catalog/products?limit=100");
  expect(response.ok(), "the catalog API is reachable through /api").toBeTruthy();
  const { items } = (await response.json()) as { items: CatalogProduct[] };
  const product =
    items.find((p) => p.slug === "tidy-desk") ??
    items.find((p) => p.delivers_license_key && p.prices.length === 1 && p.prices[0].kind === "one_time" && p.prices[0].amount_cents >= 50);
  expect(product, "a one-time product with a license key is seeded").toBeTruthy();
  return product!;
}

async function cartCount(page: Page) {
  return page.getByRole("link", { name: /^Cart/ });
}

test.describe("storefront: buy a one-time product (demo payments)", () => {
  test("signed-out visitors are sent to log in before checkout", async ({ page }) => {
    await page.goto("/checkout");
    await expect(page).toHaveURL(/\/login\?next=%2Fcheckout$/);
  });

  test("guest adds to cart, signs up, pays, and gets a receipt with the license key", async ({ page }) => {
    const product = await pickOneTimeProduct(page.request);

    // Product page (server-rendered, indexable).
    await page.goto(`/p/${product.slug}`);
    await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(await cartCount(page)).toHaveAccessibleName("Cart, 1 item");

    // Cart.
    await page.goto("/cart");
    await expect(page.getByRole("link", { name: product.name })).toBeVisible();
    const summary = page.getByRole("region", { name: "Summary" });
    await expect(summary.locator('[data-row="total"]')).toContainText("$");

    // Sign up through the API (the browser's cookie jar): the guest cart merges into the account.
    const email = `e2e-buyer-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
    const registered = await page.request.post("/api/v1/auth/register", {
      headers: CSRF,
      data: { email, password: "e2e-password-1234", name: "E2E Buyer" },
    });
    expect(registered.status(), await registered.text()).toBe(201);

    // Checkout: billing address, live tax quote.
    await summary.getByRole("link", { name: "Check out" }).click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(page.getByRole("heading", { level: 1, name: "Checkout" })).toBeVisible();
    await page.getByLabel("Country").selectOption("US");
    await page.getByLabel("Street address").fill("500 Congress Ave");
    await page.getByLabel("City").fill("Austin");
    const quoted = page.waitForResponse((r) => r.url().endsWith("/api/v1/checkout/quote") && r.request().method() === "POST");
    await page.getByLabel("State").fill("TX");
    await page.getByLabel("ZIP code").fill("78701");
    expect((await quoted).ok()).toBeTruthy();
    const orderSummary = page.getByRole("region", { name: "Order summary" });
    await expect(orderSummary.locator('[data-row="tax"]')).toBeVisible();
    await expect(orderSummary.getByText(product.name)).toBeVisible();

    // One POST /checkout with an Idempotency-Key.
    const created = page.waitForResponse((r) => r.url().endsWith("/api/v1/checkout") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Continue to payment" }).click();
    const checkout = await created;
    expect(checkout.status()).toBe(201);
    expect(checkout.request().headers()["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
    const { order_number: orderNumber } = (await checkout.json()) as { order_number: string };

    // Demo payment panel.
    const demo = page.getByRole("region", { name: "Test payment (demo mode)" });
    await expect(demo).toBeVisible();
    await demo.getByRole("button", { name: "Pay successfully" }).click();

    // Completion page polls the order, then shows the receipt.
    await expect(page).toHaveURL(new RegExp(`/checkout/complete\\?order=${orderNumber}$`));
    await expect(page.getByRole("heading", { name: "Thank you, your order is confirmed" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(orderNumber).first()).toBeVisible();
    const receipt = page.getByRole("region", { name: "Receipt" });
    await expect(receipt.getByText(product.name, { exact: true })).toBeVisible();
    await expect(receipt.getByRole("button", { name: `Copy license key for ${product.name}` })).toBeVisible({ timeout: 15_000 });
    await expect(receipt.locator("code").first()).not.toBeEmpty();

    // The cart converted into the order.
    await expect(await cartCount(page)).toHaveAccessibleName("Cart");
  });
});
