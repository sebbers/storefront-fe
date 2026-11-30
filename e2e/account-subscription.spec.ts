import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * "Start a subscription" in demo mode (SPEC "Frontend quality bar"): register, buy a plan
 * with a free trial (or a monthly price), complete the payment the way the fake payment panel
 * does, and see the subscription in /account/subscriptions; then cancel and resume it.
 *
 * Needs storefront-api running the fake payment provider (the default outside prod), with
 * GET /config/public and the dev /dev/fake-payments endpoints (contract v0.3.0). Skips itself
 * when they are missing or the API runs Stripe.
 *
 * Against a deployed app, set E2E_BASE_URL: playwright.config.ts then skips its local
 * webServer. BASE_URL is accepted too and points this spec at that host, but the config still
 * boots a local `next dev` first unless E2E_BASE_URL is set.
 *
 *   E2E_BASE_URL=https://staging.tillset.com npx playwright test e2e/account-subscription.spec.ts
 *   API_URL=http://localhost:8101 npm run e2e -- e2e/account-subscription.spec.ts
 */

const BASE_URL = process.env.E2E_BASE_URL ?? process.env.BASE_URL;
if (BASE_URL) test.use({ baseURL: BASE_URL });

const CSRF = { "X-Requested-With": "storefront" };
const ADDRESS = { line1: "1 Market St", line2: "", city: "San Francisco", region: "CA", postal_code: "94105", country: "US" };

interface Plan {
  productName: string;
  priceId: number;
  trialDays: number;
}

/** A recurring price from the catalog, preferring one with a free trial. */
async function findPlan(request: APIRequestContext): Promise<Plan> {
  const response = await request.get("/api/v1/catalog/products", { params: { limit: 100 } });
  expect(response.ok(), "catalog loads").toBeTruthy();
  const body = await response.json();
  const products: { name: string; prices: { id: number; kind: string; interval: string | null; trial_days: number }[] }[] = Array.isArray(body)
    ? body
    : body.items;
  const plans = products.flatMap((p) =>
    p.prices.filter((price) => price.kind === "recurring").map((price) => ({ productName: p.name, priceId: price.id, trialDays: price.trial_days, interval: price.interval })),
  );
  const plan = plans.find((p) => p.trialDays > 0) ?? plans.find((p) => p.interval === "month");
  expect(plan, "the catalog has a subscription plan (run scripts.seed)").toBeTruthy();
  return plan!;
}

/**
 * Cart -> checkout -> confirm, through the app's /api proxy with the browser's own cookies:
 * the same calls the storefront's fake payment panel makes. A trial checkout is a SetupIntent
 * (mode "setup"), a paid one a PaymentIntent (mode "payment").
 */
async function buy(request: APIRequestContext, priceId: number): Promise<string> {
  const add = await request.post("/api/v1/cart/items", { headers: CSRF, data: { price_id: priceId, quantity: 1 } });
  expect(add.ok(), `add to cart: ${await add.text()}`).toBeTruthy();

  const checkout = await request.post("/api/v1/checkout", {
    headers: { ...CSRF, "Idempotency-Key": crypto.randomUUID() },
    data: { billing_address: ADDRESS },
  });
  expect(checkout.ok(), `checkout: ${await checkout.text()}`).toBeTruthy();
  const { order_number: number, mode } = (await checkout.json()) as { order_number: string; mode: "payment" | "setup" | "none" };

  if (mode !== "none") {
    const action = mode === "setup" ? "setup-succeed" : "succeed";
    const paid = await request.post(`/api/v1/dev/fake-payments/${encodeURIComponent(number)}/${action}`, { headers: CSRF });
    expect(paid.ok(), `fake payment: ${await paid.text()}`).toBeTruthy();
  }

  await expect
    .poll(async () => (await (await request.get(`/api/v1/checkout/orders/${encodeURIComponent(number)}`)).json()).status, {
      message: `order ${number} is paid`,
      timeout: 15_000,
    })
    .toBe("paid");
  return number;
}

test.describe("account: start a subscription (demo mode)", () => {
  test("register, buy a plan, see it in Subscriptions, cancel and resume", async ({ page }) => {
    const config = await page.request.get("/api/v1/config/public");
    test.skip(!config.ok(), "needs storefront-api with GET /config/public (contract v0.3.0)");
    test.skip((await config.json()).payment_provider !== "fake", "demo mode only: the API must use the fake payment provider");

    const plan = await findPlan(page.request);

    // Register through the UI; the API signs the new account in.
    const email = `e2e-sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
    await page.goto("/register?next=%2Faccount");
    await expect(page.getByRole("heading", { level: 1, name: "Create your Tillset account" })).toBeVisible();
    await page.getByLabel("Name").fill("Sub Scriber");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("e2e-password-long");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { level: 1, name: "Hi, Sub" })).toBeVisible();
    await expect(page.getByText("Verify your email")).toBeVisible();

    const order = await buy(page.request, plan.priceId);

    // The subscription shows up, live, with its next (or first) charge.
    await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Subscriptions" }).click();
    await expect(page).toHaveURL(/\/account\/subscriptions$/);
    const card = page.getByRole("article", { name: plan.productName });
    await expect(card).toBeVisible();
    await expect(card.getByText(plan.trialDays > 0 ? "Trial" : "Active", { exact: true })).toBeVisible();
    await expect(card.getByText(plan.trialDays > 0 ? "First charge" : "Next charge")).toBeVisible();
    if (plan.trialDays > 0) await expect(card.getByText("Trial ends")).toBeVisible();

    // Cancel at period end (confirmed in a dialog), then resume.
    await card.getByRole("button", { name: "Cancel subscription" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel at period end" }).click();
    await expect(card.getByText("Canceling", { exact: true })).toBeVisible();
    await expect(card.getByText("Access ends")).toBeVisible();
    await card.getByRole("button", { name: "Resume subscription" }).click();
    await expect(card.getByText(plan.trialDays > 0 ? "Trial" : "Active", { exact: true })).toBeVisible();
    await expect(card.getByRole("button", { name: "Cancel subscription" })).toBeVisible();

    // The order is in the history, and the overview lists the plan.
    await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Orders" }).click();
    await expect(page.getByRole("link", { name: order })).toBeVisible();
    await page.getByRole("navigation", { name: "Account" }).getByRole("link", { name: "Overview" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { level: 2, name: "Active subscriptions" })).toBeVisible();
    // Visited routes stay mounted but hidden (Next keeps their UI state), so match visible text only.
    await expect(page.getByRole("main").getByText(plan.productName, { exact: true }).filter({ visible: true })).toBeVisible();
  });
});
