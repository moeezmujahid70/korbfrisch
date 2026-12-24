import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { Client } from "pg";
import { DATABASE_URL } from "../playwright.config";

const db = new Client({ connectionString: DATABASE_URL });
test.beforeAll(() => db.connect());
test.afterAll(() => db.end());

test.beforeEach(async () => {
  await db.query("TRUNCATE order_items, orders");
  await db.query("UPDATE delivery_days SET is_open = true");
  await db.query("UPDATE products SET available = true");
  await setMuttonPrice(1699);
});

const setMuttonPrice = (cents: number) =>
  db.query(
    "UPDATE product_options SET price_cents = $1 WHERE product_id = (SELECT id FROM products WHERE slug = 'mutton')",
    [cents],
  );
const savedOrders = async () => (await db.query("SELECT * FROM orders ORDER BY id")).rows;
const optionId = async (slug: string): Promise<number> =>
  (
    await db.query(
      "SELECT o.id FROM product_options o JOIN products p ON p.id = o.product_id WHERE p.slug = $1 AND o.is_default",
      [slug],
    )
  ).rows[0].id;

const NAME = "Alex Muster";
const ADDRESS = "Beispielwohnheim, Musterstraße 1";

async function fillBasket(page: Page) {
  const basket = {
    [await optionId("chicken")]: 2,
    [await optionId("mutton")]: 1,
    [await optionId("biryani-masala")]: 1,
  };
  await page.goto("/en");
  await page.evaluate((b) => localStorage.setItem("korbfrisch.basket", JSON.stringify(b)), basket);
}

async function fillDetails(page: Page) {
  await page.locator("[name=name]").fill(NAME);
  await page.locator("[name=phone]").fill("0151 23456789");
  await page.locator("[name=address]").fill(ADDRESS);
}

const closeFirstDay = () =>
  db.query(
    "UPDATE delivery_days SET is_open = false WHERE id = (SELECT id FROM delivery_days WHERE deadline_at > now() ORDER BY date LIMIT 1)",
  );

/** What happens when the customer switches back from another app. */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

async function goToReview(page: Page) {
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await page.getByRole("button", { name: /Review order/ }).click();
  await expect(page.getByRole("button", { name: /Order now/ })).toBeEnabled();
}

test("direct order in German, from the shop to the confirmation", async ({ page }) => {
  await page.goto("/de");
  await page.getByRole("link", { name: "Jetzt einkaufen" }).click();
  await page.getByRole("button", { name: "Hähnchen, Karahi-Schnitt hinzufügen" }).click();
  await page.getByRole("button", { name: "Einmal mehr Hähnchen, Karahi-Schnitt" }).click();
  await page.getByRole("button", { name: "Hammelfleisch, Curry-Schnitt hinzufügen" }).click();
  await page.getByRole("searchbox").fill("biryani masala");
  await page.getByRole("button", { name: "Biryani-Masala hinzufügen" }).click();
  await page.getByRole("link", { name: /Zum Warenkorb/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: /Bestellung prüfen/ }).click();
  await page.getByRole("button", { name: /Jetzt bestellen/ }).click();

  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await expect(page.getByText("36,76 €", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Warenkorb, leer" })).toBeVisible();
  const [order] = await savedOrders();
  expect(order).toMatchObject({
    source: "website",
    locale: "de",
    name: NAME,
    phone: "+4915123456789",
    estimated_total_cents: 3676,
  });
});

test("WhatsApp order is saved and the message is private", async ({ page }) => {
  const opened: string[] = [];
  await page.route("https://wa.me/**", (route) => {
    opened.push(decodeURIComponent(route.request().url()));
    return route.fulfill({ contentType: "text/html", body: "WhatsApp" });
  });
  await goToReview(page);
  await page.getByRole("button", { name: "Order via WhatsApp" }).click();
  await expect(page).toHaveURL(/wa\.me/);

  const [order] = await savedOrders();
  expect(order.source).toBe("website_whatsapp");
  expect(opened).toHaveLength(1);
  expect(opened[0]).toContain(`KF-${order.number}`);
  for (const secret of [/chicken/i, /mutton/i, /Alex/, /Muster/, /23456789/]) {
    expect(opened[0]).not.toMatch(secret);
  }

  await page.goBack();
  await expect(page.getByText(`KF-${order.number}`)).toBeVisible();
  await page.waitForTimeout(500);
  expect(opened).toHaveLength(1);
});

test("a changed price needs a second confirmation", async ({ page }) => {
  await goToReview(page);
  await setMuttonPrice(1799);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/The new total is €37\.76/)).toBeVisible();
  expect(await savedOrders()).toHaveLength(0);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect((await savedOrders())[0].estimated_total_cents).toBe(3776);
});

test("a price that changes in the background is announced", async ({ page }) => {
  await goToReview(page);
  await setMuttonPrice(1799);
  await comeBack(page);
  await expect(page.getByText(/The new total is €37\.76/)).toBeInViewport();
  await page.getByRole("button", { name: /Order now · €37\.76/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
});

test("the basket page never switches a closed day by itself", async ({ page }) => {
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await closeFirstDay();
  await comeBack(page);
  await expect(page.getByText(/This delivery day has just closed/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Review order/ })).toBeDisabled();
  await page.getByRole("button", { name: "Choose delivery day" }).click();
  await page.getByRole("dialog").getByRole("radio").first().check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[name=name]")).toHaveValue(NAME);
  await page.getByRole("button", { name: /Review order/ }).click();
  await expect(page.getByRole("button", { name: /Order now/ })).toBeEnabled();
});

test("a lost answer can still be retried after the day has closed", async ({ page }) => {
  await goToReview(page);
  let lost = false;
  await page.route("**/api/orders", async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/may already have arrived/)).toBeVisible();
  await closeFirstDay();
  const refreshed = page.waitForResponse(/_rsc=/);
  await comeBack(page);
  await refreshed;
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toHaveLength(1);
});

test("an item that sells out while a request fails leads back to the basket", async ({ page }) => {
  await goToReview(page);
  let fail = () => {};
  await page.route("**/api/orders", async (route) => {
    await new Promise<void>((resolve) => (fail = resolve));
    await route.abort();
  });
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByRole("button", { name: "Sending…" })).toBeVisible();
  await db.query("UPDATE products SET available = false WHERE slug = 'mutton'");
  const refreshed = page.waitForResponse(/_rsc=/);
  await comeBack(page);
  await refreshed;
  await page.waitForTimeout(300);
  fail();
  await expect(page.getByText("No longer available", { exact: true })).toBeVisible();
});

test("a closed day keeps the details and asks for another day", async ({ page }) => {
  await goToReview(page);
  const open = "SELECT id FROM delivery_days WHERE deadline_at > now()";
  const days = (await db.query(open)).rows.length;
  await closeFirstDay();
  await page.route(/_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.getByRole("button", { name: /Order now/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  // The closed day must never be offered, not even for a moment.
  expect(await sheet.getByRole("radio").count()).toBe(days - 1);
  await sheet.getByRole("radio").first().check();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(NAME)).toBeVisible();
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect((await savedOrders())[0].address).toBe(ADDRESS);
});

test("a double tap makes one order", async ({ page }) => {
  await goToReview(page);
  await page.route("**/api/orders", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await page.getByRole("button", { name: /Order now/ }).dblclick();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toHaveLength(1);
});

test("a retry after a lost answer makes one order", async ({ page }) => {
  await goToReview(page);
  let lost = false;
  await page.route("**/api/orders", async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch(); // the server saves the order, but the answer never arrives
    await route.abort();
  });
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/may already have arrived/)).toBeVisible();
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toHaveLength(1);
});

test("sold-out and removed items in an old basket can be taken out", async ({ page }) => {
  await fillBasket(page);
  const beef = await optionId("beef");
  await page.evaluate((id) => {
    const basket = JSON.parse(localStorage.getItem("korbfrisch.basket")!);
    localStorage.setItem("korbfrisch.basket", JSON.stringify({ ...basket, [id]: 1, 999999: 1 }));
  }, beef);
  await db.query("UPDATE products SET available = false WHERE slug = 'beef'");
  await page.goto("/en/basket");
  await expect(page.getByText("No longer available", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Review order/ })).toBeDisabled();
  await page.getByRole("button", { name: "Remove" }).first().click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: /Review order · €36\.76/ })).toBeEnabled();
});

test("missing details are explained and focused", async ({ page }) => {
  await fillBasket(page);
  await page.goto("/en/basket");
  await page.getByRole("button", { name: /Review order/ }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page.locator("[name=name]")).toBeFocused();
});

test("choosing another cut", async ({ page }) => {
  await page.goto("/en/product/chicken");
  await page.getByRole("button", { name: "Change cut" }).click();
  await page.getByRole("radio", { name: /biryani cut/i }).check();
  await page.getByRole("button", { name: "Use biryani cut" }).click();
  await expect(page.getByRole("heading", { name: "Chicken, biryani cut" })).toBeVisible();
  await page.getByRole("button", { name: /Add to basket/ }).click();
  await page.getByRole("link", { name: "View basket" }).click();
  await expect(page.getByText("Chicken, biryani cut")).toBeVisible();
});

test("the demo is marked and kept out of search engines", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByText("Demo, no real orders.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

for (const locale of ["de", "en"]) {
  test(`every page fits 360 px and is accessible (${locale})`, async ({ page }) => {
    test.setTimeout(45_000);
    await goToReview(page);
    await page.getByRole("button", { name: /Order now/ }).click();
    await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
    const confirmation = new URL(page.url()).pathname.replace("/en", "");
    await fillBasket(page);

    for (const path of ["", "/shop", "/product/chicken", "/basket", "/review", confirmation, "/nope"]) {
      await page.goto(`/${locale}${path}`);
      await expect(page.locator("main")).not.toBeEmpty();
      const size = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        window: window.innerWidth,
        small: [...document.querySelectorAll("a, button")]
          .filter((e) => e.closest("main, header, dialog") && !e.closest("article h3"))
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
  });
}
