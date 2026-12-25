import { expect, type Locator, test } from "@playwright/test";
import { ADDRESS, checkPage, db, fillBasket, fillDetails, NAME, openAdmin, resetShop } from "./helpers";

test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false });
test.beforeEach(resetShop);

const box = async (locator: Locator) => (await locator.boundingBox())!;

test("the shop shows categories, a grid and the basket side by side", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("banner").getByRole("link", { name: "Shop", exact: true }).click();
  await page.waitForURL("**/en/shop");
  const cards = page.getByRole("article");
  const [first, second] = [await box(cards.nth(0)), await box(cards.nth(1))];
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThan(first.x + first.width);

  const basket = page.getByRole("complementary", { name: "Your basket" });
  await expect(basket.getByText("Your basket is empty")).toBeVisible();
  await page.getByRole("button", { name: "Add Mutton, curry cut" }).click();
  await expect(basket.getByText("1 × Mutton, curry cut")).toBeVisible();
  await expect(basket.getByText("€16.99").first()).toBeVisible();
  expect((await box(basket)).x).toBeGreaterThan(second.x + second.width);
  expect((await box(page.getByRole("button", { name: "Groceries" }))).x).toBeLessThan(first.x);
  await expect(page.getByRole("link", { name: "View basket" })).toHaveCount(1);
  await page.getByRole("button", { name: "Groceries" }).click();
  await expect(cards).toHaveCount(2);
  await basket.getByRole("link", { name: "View basket" }).click();
  await page.waitForURL("**/en/basket");
});

test("a product can be added without scrolling, with the photo beside it", async ({ page }) => {
  await page.goto("/en/product/chicken");
  const add = page.getByRole("button", { name: /Add to basket/ });
  await expect(add).toBeInViewport({ ratio: 1 });
  const title = await box(page.getByRole("heading", { level: 1 }));
  expect(title.x).toBeGreaterThan(600);
  expect((await box(add)).x).toBe(title.x);
  await page.getByRole("button", { name: "Change cut" }).click();
  const sheet = await box(page.getByRole("dialog"));
  expect(sheet.y + sheet.height).toBeLessThan(780);
});

test("an order from start to end, form and total side by side", async ({ page }) => {
  await fillBasket(page);
  await page.goto("/en/basket");
  const review = page.getByRole("button", { name: /Review order/ });
  await expect(review).toBeInViewport({ ratio: 1 });
  expect((await box(review)).x).toBeGreaterThan((await box(page.locator("[name=name]"))).x + 400);
  await fillDetails(page);
  await review.click();
  await expect(page.getByText(`${NAME}, ${ADDRESS}`)).toBeVisible();
  const order = page.getByRole("button", { name: /Order now/ });
  await expect(order).toBeInViewport({ ratio: 1 });
  await order.click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
});

test("the admin panel has its navigation on the left", async ({ page }) => {
  await openAdmin(page, "/en/admin");
  const sections = page.getByRole("navigation", { name: "Sections" });
  for (const name of ["Reports", "Contact & halal", "Launch checklist", "Products"]) {
    await sections.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(sections.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
  const rows = page.getByRole("main").getByRole("listitem");
  expect((await box(rows.nth(1))).y).toBe((await box(rows.nth(0))).y);
  expect((await box(sections)).x).toBeLessThan((await box(rows.nth(0))).x);
});

for (const width of [768, 1024, 1280, 1920]) {
  test(`pages fit ${width} px and are accessible`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 800 });
    const locale = width === 1024 ? "de" : "en"; // German is longer, so it gets the tightest size
    await db.query(
      "INSERT INTO legal_pages (kind, text_de, text_en, published) VALUES ('imprint', '## A', '## A', true)",
    );
    await fillBasket(page);
    for (const path of ["", "/shop", "/product/chicken", "/basket", "/faq", "/legal/imprint"]) {
      await checkPage(page, `/${locale}${path}`);
    }
    await openAdmin(page, `/${locale}/admin`);
    for (const path of ["", "/orders", "/products", "/delivery", "/reports", "/launch", "/products/new"]) {
      await checkPage(page, `/${locale}/admin${path}`);
    }
  });
}
