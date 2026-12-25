import { expect, type Page, test } from "@playwright/test";
import { checkPage, db, fillBasket, goToReview, openAdmin, resetShop, setHalal } from "./helpers";

test.beforeEach(resetShop);
// The API counts orders per visitor. An address of their own keeps these below the limit.
test.use({ extraHTTPHeaders: { "x-real-ip": "192.0.2.1" } });

const LIGHT = "rgb(251, 245, 232)";
const DARK = "rgb(27, 18, 29)";
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

test("the look follows the device until someone chooses", async ({ page }) => {
  await page.goto("/en");
  expect(await background(page)).toBe(LIGHT);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background(page)).toBe(DARK);

  const look = page.getByRole("contentinfo").getByRole("group", { name: "Appearance" });
  await expect(look.getByRole("button", { name: "Automatic" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await look.getByRole("button", { name: "Light" }).click();
  expect(await background(page)).toBe(LIGHT);
  await look.getByRole("button", { name: "Dark" }).click();
  await page.emulateMedia({ colorScheme: "light" });
  expect(await background(page)).toBe(DARK);
  await page.goto("/de/shop");
  expect(await background(page)).toBe(DARK);
  await page.goto("/en");
  await expect(look.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  await look.getByRole("button", { name: "Automatic" }).click();
  expect(await background(page)).toBe(LIGHT);
  expect(await page.context().cookies()).not.toContainEqual(
    expect.objectContaining({ name: "kf_theme" }),
  );
});

test("the server already sends the chosen look", async ({ request }) => {
  const html = async (theme: string) =>
    (await request.get("/en", { headers: { Cookie: `kf_theme=${theme}` } })).text();
  expect(await html("dark")).toMatch(/<html[^>]*data-theme="dark"/);
  expect(await html('"><script>')).not.toMatch(/<html[^>]*data-theme/);
});

test("printing is always light", async ({ page }) => {
  await page
    .context()
    .addCookies([{ name: "kf_theme", value: "dark", url: "http://localhost:3100" }]);
  await page.goto("/en");
  expect(await background(page)).toBe(DARK);
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  expect(await background(page)).toBe(LIGHT);
});

for (const width of [360, 1280]) {
  test(`the shop is accessible in the dark look at ${width} px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: "dark" });
    await setHalal("2099-01-01");
    await db.query("UPDATE products SET available = false WHERE slug = 'beef'");
    await fillBasket(page);
    for (const path of [
      "",
      "/shop",
      "/product/mutton",
      "/basket",
      "/contact",
      "/faq",
      "/halal",
      "/delivery",
      "/login",
    ]) {
      await checkPage(page, `/en${path}`);
    }
    await goToReview(page);
    await checkPage(page, "/en/review");
    await page.getByRole("button", { name: /Order now/ }).click();
    await page.waitForURL("**/order/*");
    await checkPage(page, new URL(page.url()).pathname);
  });

  test(`the admin panel is accessible in the dark look at ${width} px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: "dark" });
    await goToReview(page);
    await page.getByRole("button", { name: /Order now/ }).click();
    await page.waitForURL("**/order/*");
    const { id } = (await db.query("SELECT id FROM orders")).rows[0];
    await checkPage(page, "/en/admin/login");
    await openAdmin(page, "/en/admin");
    for (const path of [
      "",
      "/orders",
      `/orders/${id}`,
      "/orders/new",
      "/products",
      "/products/new",
      "/delivery",
      "/reports",
      "/launch",
      "/info",
      "/messages",
    ]) {
      await checkPage(page, `/en/admin${path}`);
    }
  });
}
