import { expect, test } from "@playwright/test";

/**
 * Admin refund (SPEC "Frontend quality bar"): log in as an admin, find a paid order, refund part
 * of it, and see the refund in the order's timeline.
 *
 * Needs storefront-api running with an admin account and at least one paid order, e.g.
 *   uv run python -m scripts.create_admin --email admin@example.com --password 'admin-password-123'
 *   uv run python -m scripts.load_test_data --scale 0.002     # paid orders (fake provider)
 *
 * Environment:
 *   E2E_BASE_URL      an already-running web app; playwright.config then starts no web server
 *   BASE_URL          the web app for this spec only (playwright.config still starts its own
 *                     dev server unless E2E_BASE_URL is set, so prefer E2E_BASE_URL)
 *   ADMIN_EMAIL       default admin@example.com
 *   ADMIN_PASSWORD    default admin-password-123
 */
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@example.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "admin-password-123";

if (process.env.BASE_URL) test.use({ baseURL: process.env.BASE_URL });

test.describe("admin refund", () => {
  // Refunds change shared data: run once, on desktop.
  test.skip(({ isMobile }) => isMobile, "Runs on the desktop project only");

  test("partially refunds a paid order and shows it in the timeline", async ({ page }) => {
    // Log in through the app's /api proxy, so the httpOnly session cookie lands in this browser.
    const login = await page.request.post("/api/v1/auth/login", {
      headers: { "X-Requested-With": "storefront" },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(login.ok(), `admin login failed (${login.status()}): set ADMIN_EMAIL / ADMIN_PASSWORD`).toBeTruthy();

    // Find a paid order.
    await page.goto("/admin/orders");
    await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
    await page.getByLabel("Status").selectOption("paid");
    // Checkout orders only: a granted product or a redeem code makes a paid $0 redemption
    // order, which has nothing to refund.
    await page.getByLabel("Kind").selectOption("checkout");
    const table = page.getByRole("table", { name: "Orders" });
    // Wait for the filtered list (the first data row is a paid checkout) before picking one.
    await expect(table.getByRole("row").nth(1), "no paid checkout orders: load some test data first").toContainText("Paid");
    await expect(table.getByRole("row").nth(1)).toContainText(/checkout/i);
    // A 100%-off checkout totals $0.00 and has nothing to refund: take the first row that doesn't.
    const refundable = table
      .getByRole("row")
      .filter({ has: page.getByRole("link") })
      .filter({
        hasNot: page.getByRole("cell", { name: "$0.00", exact: true }),
      })
      .first();
    const firstOrder = refundable.getByRole("link").first();
    await expect(firstOrder, "no paid checkout order with a non-zero total on the first page").toBeVisible();
    const orderNumber = (await firstOrder.textContent())?.trim() ?? "";
    await firstOrder.click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText(orderNumber);
    const refundButton = page.getByRole("button", { name: "Refund", exact: true });
    await expect(refundButton).toBeEnabled();
    await refundButton.click();

    const dialog = page.getByRole("dialog", { name: `Refund order ${orderNumber}` });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("remaining-refundable")).toContainText("$");

    // Too much is refused next to the field, before any request.
    await dialog.getByLabel(/Amount/).fill("999999999");
    await dialog.getByRole("button", { name: "Refund", exact: true }).click();
    await expect(dialog.getByText(/can still be refunded/)).toBeVisible();

    // A partial refund of $0.50.
    const reason = `E2E partial refund ${Date.now()}`;
    await dialog.getByLabel(/Amount/).fill("0.50");
    await expect(dialog.getByText(/will remain refundable after this refund/)).toBeVisible();
    await dialog.getByLabel("Reason").fill(reason);
    await dialog.getByRole("button", { name: "Refund $0.50" }).click();
    await expect(dialog).toBeHidden();

    // The refund shows in the payments table and in the timeline.
    await expect(page.getByRole("table", { name: "Payments and refunds" }).getByText(reason)).toBeVisible();
    const timeline = page.getByRole("list", { name: "Order timeline" });
    const entry = timeline.getByRole("listitem").filter({ hasText: reason });
    await expect(entry).toContainText(/Refund/);
    await expect(entry).toContainText("$0.50");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Partially refunded|Refunded/);
  });
});
