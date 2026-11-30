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
 *   BASE_URL          the web app (default: playwright.config's baseURL)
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
    const table = page.getByRole("table", { name: "Orders" });
    const firstOrder = table.getByRole("row").nth(1).getByRole("link").first();
    await expect(firstOrder, "no paid orders: load some test data first").toBeVisible();
    // Wait for the filtered list (every row says Paid) before picking one.
    await expect(table.getByRole("row").nth(1)).toContainText("Paid");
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
