import { expect, test } from "@playwright/test";

test.describe("home page", () => {
  test("renders the shell and sets the visitor cookie before anything else", async ({ page, context }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    // The proxy mints sf_vid on the very first response (the analytics contract).
    const setCookie = (await response?.allHeaders())?.["set-cookie"] ?? "";
    expect(setCookie).toMatch(/sf_vid=[A-Za-z0-9_-]{16,64}/);
    const vid = (await context.cookies()).find((c) => c.name === "sf_vid");
    expect(vid?.sameSite).toBe("Lax");
    expect(vid?.httpOnly).toBe(false);

    await expect(page).toHaveTitle(/Tillset/);
    await expect(page.getByRole("link", { name: "Tillset home" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("Tillset");
  });

  test("keeps the same visitor id across navigations", async ({ page, context }) => {
    await page.goto("/");
    const first = (await context.cookies()).find((c) => c.name === "sf_vid")?.value;
    await page.goto("/login");
    const second = (await context.cookies()).find((c) => c.name === "sf_vid")?.value;
    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });

  test("sends signed-out visitors from /account to /login?next=", async ({ page }) => {
    await page.goto("/account/orders");
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Forders$/);
  });

  test("has a skip link to the main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  });
});
