import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { Pool } from "pg";
import { ADMIN_PASSWORD, DATABASE_URL } from "../playwright.config";

export const db = new Pool({ connectionString: DATABASE_URL, max: 1, allowExitOnIdle: true });

/** Every test starts with the demo products, open days and no orders. */
export async function resetShop() {
  await db.query(
    "TRUNCATE notifications, messages, order_items, orders, coupons, customers, customer_sessions, login_codes",
  );
  await db.query("UPDATE delivery_days SET is_open = true");
  await db.query("UPDATE products SET available = true, image_key = NULL");
  await db.query("UPDATE products SET goes_with = '{}' WHERE slug = 'red-lentils'");
  await db.query("UPDATE product_options SET hidden = false");
  await db.query("TRUNCATE legal_pages");
  await db.query("UPDATE settings SET opened_at = NULL, launch_checks = '{}'");
  await db.query(
    "UPDATE settings SET min_order_cents = 3000, delivery_fee_cents = 200, free_delivery_from_cents = NULL, max_orders_per_day = NULL, notice_de = NULL, notice_en = NULL, notice_until = NULL",
  );
  for (const detail of ["ingredients", "allergens", "storage", "producer"]) {
    await db.query(`UPDATE products SET ${detail}_de = NULL, ${detail}_en = NULL`);
  }
  await db.query(
    "UPDATE settings SET contact_phone = NULL, contact_email = NULL, contact_telegram = NULL, halal_de = NULL, halal_en = NULL, halal_valid_until = NULL, halal_certificate_key = NULL",
  );
  await setMuttonPrice(1699);
}

export const setHalal = (validUntil: string) =>
  db.query(
    "UPDATE settings SET contact_phone = '+499111234567', contact_email = 'hello@example.com', halal_de = 'Von der Metzgerei Muster.', halal_en = 'From Muster butchers.', halal_valid_until = $1",
    [validUntil],
  );
export const productId = async (slug: string): Promise<number> =>
  (await db.query("SELECT id FROM products WHERE slug = $1", [slug])).rows[0].id;

export const setMuttonPrice = (cents: number) =>
  db.query(
    "UPDATE product_options SET price_cents = $1 WHERE product_id = (SELECT id FROM products WHERE slug = 'mutton')",
    [cents],
  );
export const savedOrders = async () => (await db.query("SELECT * FROM orders ORDER BY id")).rows;
export const optionId = async (slug: string, isDefault = true): Promise<number> =>
  (
    await db.query(
      "SELECT o.id FROM product_options o JOIN products p ON p.id = o.product_id WHERE p.slug = $1 AND o.is_default = $2",
      [slug, isDefault],
    )
  ).rows[0].id;

export const NAME = "Alex Muster";
export const ADDRESS = "Beispielwohnheim, Musterstraße 1";

export async function setBasket(page: Page, basket: Record<number, number>) {
  await page.goto("/en");
  await page.evaluate((b) => localStorage.setItem("korbfrisch.basket", JSON.stringify(b)), basket);
}

export const fillBasket = async (page: Page) =>
  setBasket(page, {
    [await optionId("chicken")]: 2,
    [await optionId("mutton")]: 1,
    [await optionId("biryani-masala")]: 1,
  });

export async function fillDetails(page: Page) {
  await page.locator("[name=name]").fill(NAME);
  await page.locator("[name=phone]").fill("0151 23456789");
  await page.locator("[name=address]").fill(ADDRESS);
}

export async function goToReview(page: Page) {
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await page.getByRole("button", { name: /Review order/ }).click();
  await expect(page.getByRole("button", { name: /Order now/ })).toBeEnabled();
}

/** Fits 360 px, has large tap targets and no serious accessibility problem. */
export async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).not.toBeEmpty();
  const size = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    window: window.innerWidth,
    small: [...document.querySelectorAll("a, button")]
      .filter((e) => e.closest("main, header, footer, dialog, nav") && !e.closest("article h3"))
      .map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }))
      .filter(({ box }) => box.height > 0 && (box.height < 48 || box.width < 48))
      .map(({ text, box }) => `${text} ${box.width}x${box.height}`),
  }));
  expect(size.page, `${path} scrolls sideways`).toBeLessThanOrEqual(size.window);
  expect(size.small, `${path} has small tap targets`).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`),
  ).toEqual([]);
}

/** Opens an admin page as a visitor, logs in and waits for that same page. */
export async function openAdmin(page: Page, path: string) {
  await page.goto(path);
  await logIn(page);
  await expect(page).toHaveURL(path);
}

export async function logIn(page: Page) {
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.locator("[name=password]").fill(ADMIN_PASSWORD);
  await page.locator("[type=submit]").click();
}
