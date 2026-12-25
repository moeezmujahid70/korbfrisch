import { expect, type Page, test } from "@playwright/test";
import {
  checkPage,
  db,
  fillBasket,
  fillDetails,
  openAdmin,
  resetShop,
  savedOrders,
} from "./helpers";

test.beforeEach(resetShop);

const addCoupon = (changes: Record<string, unknown> = {}) => {
  const fields = {
    code: "WELCOME10",
    key: "WELCOME10",
    kind: "percent",
    value: 10,
    starts_on: "2020-01-01",
    ends_on: "2099-12-31",
    max_uses_per_phone: 1,
    paused: false,
    ...changes,
  };
  const names = Object.keys(fields);
  return db.query(
    `INSERT INTO coupons (${names.join(", ")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(", ")})`,
    Object.values(fields),
  );
};
const storedCoupon = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("korbfrisch.coupon") ?? "null"));

// The basket of fillBasket: goods €34.76, delivery €2.00, total €36.76.
test("an order from a coupon link on a phone", async ({ page }) => {
  await addCoupon({ max_uses: 1 });
  await page.goto("/en/c/welcome10");
  await expect(page.getByText("10% off")).toBeVisible();
  await expect(page.getByText("Coupon WELCOME10 is saved")).toBeVisible();
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByText("−€3.48")).toBeVisible();
  await fillDetails(page);
  await page.getByRole("button", { name: "Review order · €33.28" }).click();
  await expect(page.getByText("Coupon WELCOME10")).toBeVisible();
  await page.getByRole("button", { name: "Order now · €33.28" }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await expect(page.getByText("−€3.48")).toBeVisible();
  await expect(page.getByText("€33.28", { exact: true })).toBeVisible();
  expect(await savedOrders()).toMatchObject([
    { coupon_code: "WELCOME10", estimated_discount_cents: 348, estimated_total_cents: 3328 },
  ]);
  expect(await storedCoupon(page)).toBeNull();
  await page.goto("/en/c/WELCOME10");
  await expect(page.getByText("This coupon has been used up.")).toBeVisible();
});

test("a code is typed in, stays through a reload and can be removed", async ({ page }) => {
  await addCoupon({ kind: "fixed", value: 500 });
  await fillBasket(page);
  await page.goto("/en/basket");
  const code = page.getByLabel("Coupon code (optional)");
  await code.fill("nonsense");
  await code.press("Enter");
  await expect(page.getByText("We do not know this coupon code.")).toBeVisible();
  await code.fill("Welcome-10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("button", { name: "Review order · €31.76" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Review order · €31.76" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Review order · €36.76" })).toBeVisible();
});

test("below the minimum the coupon waits and the normal price applies", async ({ page }) => {
  await addCoupon({ min_order_cents: 3500 });
  await page.goto("/en/c/WELCOME10");
  await expect(page.getByText("is saved")).toBeVisible();
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByText("€0.24 more to use coupon WELCOME10.")).toBeVisible();
  await fillDetails(page);
  await page.getByRole("button", { name: "Review order · €36.76" }).click();
  await page.getByRole("button", { name: "Order now · €36.76" }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toMatchObject([{ coupon_code: null, estimated_discount_cents: 0 }]);
  expect(await storedCoupon(page)).toMatchObject({ code: "WELCOME10" });
});

test("a coupon that ends while ordering is explained before anything is saved", async ({
  page,
}) => {
  await addCoupon();
  await page.goto("/en/c/WELCOME10");
  await expect(page.getByText("is saved")).toBeVisible();
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await page.getByRole("button", { name: "Review order · €33.28" }).click();
  await expect(page.getByRole("button", { name: "Order now · €33.28" })).toBeEnabled();
  await db.query("UPDATE coupons SET ends_on = '2020-01-02'");
  await page.getByRole("button", { name: "Order now · €33.28" }).click();
  await expect(page.getByText("This coupon has ended. The new total is €36.76.")).toBeVisible();
  expect(await savedOrders()).toEqual([]);
  await page.getByRole("button", { name: "Order now · €36.76" }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toMatchObject([{ coupon_code: null }]);
});

test("a single-use coupon survives a lost answer, so nothing is ordered twice", async ({
  page,
}) => {
  await addCoupon({ max_uses: 1 });
  await page.goto("/en/c/WELCOME10");
  await expect(page.getByText("is saved")).toBeVisible();
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await page.getByRole("button", { name: "Review order · €33.28" }).click();
  // The order is saved, but the answer never arrives.
  await page.route("**/api/orders", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Order now · €33.28" }).click();
  await expect.poll(async () => (await savedOrders()).length).toBe(1);
  await page.unroute("**/api/orders");
  await page.goto("/en/basket");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Review order · €33.28" }).click();
  await page.getByRole("button", { name: "Order now · €33.28" }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect(await savedOrders()).toHaveLength(1);
});

test("the founder creates, shares, changes and pauses a coupon", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAdmin(page, "/en/admin");
  await page.getByRole("main").getByRole("link", { name: "Coupons" }).click();
  await page.getByRole("link", { name: "New coupon" }).click();
  await page.getByRole("button", { name: "Create coupon" }).click();
  await expect(page.getByLabel("Percent", { exact: true })).toBeFocused();
  await page.getByLabel("Percent", { exact: true }).fill("10");
  await expect(page.getByText("On a €35.00 order: €3.50 off")).toBeVisible();
  await page.getByLabel("Code (optional)").fill("dorm 10");
  await page.getByLabel("Minimum order in € (optional)").fill("35");
  await page.getByLabel("Last day").fill("2099-12-31");
  await page.getByLabel("Uses in total (optional)").fill("50");
  await page.getByRole("button", { name: "Create coupon" }).click();

  const card = page.getByRole("article", { name: "DORM10" });
  await expect(card.getByText("0 of 50 used")).toBeVisible();
  await card.getByRole("button", { name: "Share" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Only send offers to people who agreed")).toBeVisible();
  await sheet.getByRole("button", { name: "Deutsch" }).click();
  const link = "http://localhost:3100/de/c/DORM10";
  const url = new URL(
    (await sheet.getByRole("link", { name: "Share on WhatsApp" }).getAttribute("href"))!,
  );
  expect(url.origin).toBe("https://wa.me");
  expect(url.searchParams.get("text")?.replace(/\u00a0/g, " ")).toBe(
    `10 % Rabatt auf deine nächste Bestellung bei Korbfrisch.\nAb 35,00 €, bis 31. Dezember 2099.\n${link}`,
  );
  await sheet.getByRole("button", { name: "Copy link" }).click();
  await expect(sheet.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await page.keyboard.press("Escape");

  await card.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Uses in total (optional)").fill("20");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("0 of 20 used")).toBeVisible();
  await card.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("heading", { name: "Ended (1)" })).toBeVisible();
  await page.goto("/de/c/DORM10");
  await expect(page.getByText("Diesen Gutscheincode kennen wir nicht.")).toBeVisible();
});

test("the founder uses an ended coupon and weighs the meat", async ({ page }) => {
  await addCoupon({ ends_on: "2020-01-02" });
  await openAdmin(page, "/en/admin/orders/new");
  await page.getByRole("button", { name: /One more Mutton/ }).click();
  await page.getByRole("button", { name: /One more Mutton/ }).click();
  await fillDetails(page);
  await page.locator("[name=deliveryDayId]").selectOption({ index: 1 });
  await page.getByLabel("Coupon code (optional)").fill("welcome10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(
    page.getByText("This coupon has ended. You can still save the order."),
  ).toBeVisible();
  // Goods €33.98, delivery €2.00, discount €3.40.
  await page.getByRole("button", { name: "Save order · €32.58" }).click();
  await expect(page.getByText("−€3.40")).toBeVisible();
  await page.getByLabel("Total weight in g").fill("1800");
  // Goods €30.58, discount €3.06.
  await expect(page.getByText("€29.52")).toBeVisible();
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(page.getByText("−€3.06")).toBeVisible();
  expect(await savedOrders()).toMatchObject([
    { final_discount_cents: 306, final_total_cents: 2952 },
  ]);
});

for (const locale of ["de", "en"]) {
  for (const width of [360, 1280]) {
    test(`the coupon pages are accessible (${locale}, ${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await addCoupon({ min_order_cents: 3400, note: "Dorm group", max_uses: 50 });
      await addCoupon({ code: "K7F9-QX2M", key: "K7F9QX2M", kind: "free_delivery", value: 0 });
      await addCoupon({ code: "LATER", key: "LATER", starts_on: "2098-01-01" });
      await addCoupon({ code: "OLD5", key: "OLD5", kind: "fixed", value: 500, paused: true });
      await checkPage(page, `/${locale}/c/WELCOME10`);
      await expect(page.getByText(/WELCOME10/)).toBeVisible();
      await fillBasket(page);
      await checkPage(page, `/${locale}/basket`);
      await openAdmin(page, `/${locale}/admin/coupons`);
      await checkPage(page, `/${locale}/admin/coupons`);
      await checkPage(page, `/${locale}/admin/coupons/new`);
      const { id } = (await db.query("SELECT id FROM coupons LIMIT 1")).rows[0];
      await checkPage(page, `/${locale}/admin/coupons/${id}`);
    });
  }
}
