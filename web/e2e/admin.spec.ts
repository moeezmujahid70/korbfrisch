import { expect, type Page, test } from "@playwright/test";
import {
  checkPage,
  db,
  goToReview,
  logIn,
  NAME,
  openAdmin,
  optionId,
  resetShop,
  savedOrders,
  setBasket,
  productId,
} from "./helpers";

test.beforeEach(resetShop);

test("a visitor must log in and then gets the page they asked for", async ({ page }) => {
  await page.goto("/en/admin/orders?status=new");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("That password is not right.")).toBeVisible();
  await logIn(page);
  await expect(page).toHaveURL("/en/admin/orders?status=new");

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto("/en/admin/products");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("an order goes from the shop to paid, with its final weight", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  const confirmation = page.url();
  await expect(page.getByText("€36.76", { exact: true })).toBeVisible();

  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: new RegExp(NAME) }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("link", { name: "Message customer" })).toBeVisible();
  await page.getByLabel("Total weight in g").first().fill("2100");
  await expect(page.getByRole("button", { name: "Mark as packed" })).toBeDisabled();
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(page.getByText("Final total")).toBeVisible();
  await page.getByRole("button", { name: "Mark as packed" }).click();
  await page.getByRole("button", { name: "Mark as delivered" }).click();
  await expect(page.getByRole("button", { name: "Back to “Packed”" })).toBeVisible();
  await page.getByRole("switch", { name: "Paid" }).click();
  await expect(page.getByRole("switch", { name: "Paid" })).toBeChecked();
  expect((await savedOrders())[0]).toMatchObject({ status: "delivered", final_total_cents: 3756 });

  await page.goto(confirmation);
  await expect(page.getByText("€37.56", { exact: true })).toBeVisible();
});

test("a second phone cannot erase weights or miss a cancelled order", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  const path = `/en/admin/orders/${(await savedOrders())[0].id}`;
  await openAdmin(page, path);
  const other = await page.context().newPage();
  await other.goto(path);
  const save = (phone: Page) => phone.getByRole("button", { name: "Save weight" }).click();
  await other.getByLabel("Total weight in g").first().fill("2100");
  await save(other);
  await expect(other.getByText("Final total")).toBeVisible();

  await page.getByLabel("Total weight in g").last().fill("1100");
  await save(page);
  await expect(page.getByText(/changed on another device/)).toBeInViewport();
  await expect(page.getByLabel("Total weight in g").first()).toHaveValue("2100");

  await other.getByRole("button", { name: "Cancel order" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
  await expect(other.getByRole("button", { name: "Reopen" })).toBeVisible();
  await page.getByLabel("Total weight in g").last().fill("1100");
  await save(page);
  await expect(page.getByText(/Current status: Cancelled/)).toBeInViewport();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
});

test("an alert that failed is shown and can be tried again", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  const [order] = await savedOrders();
  await db.query(
    "INSERT INTO notifications (order_id, kind, status, attempts) VALUES ($1, 'telegram', 'failed', 6)",
    [order.id],
  );
  await openAdmin(page, "/en/admin");
  await expect(page.getByText("Order alerts are off.", { exact: false })).toBeVisible();
  const problem = page.getByRole("link", { name: `No alert was sent for KF-${order.number}.` });
  await expect(problem).toHaveAttribute("href", `/en/admin/orders/${order.id}`);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(problem).toBeHidden();
  const { rows } = await db.query("SELECT status, attempts FROM notifications");
  expect(rows).toEqual([{ status: "waiting", attempts: 1 }]);
});

test("the butcher list adds up confirmed orders", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: /^Butcher list for / }).click();
  await expect(page.getByText("1 new order is not included.", { exact: false })).toBeVisible();
  await page.goto("/en/admin");
  await page.getByRole("link", { name: new RegExp(NAME) }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("button", { name: "Mark as packed" })).toBeVisible();

  await page.goto("/en/admin/delivery");
  await page.getByRole("link", { name: "Butcher list" }).click();
  await expect(page.getByText("2 × about 1 kg")).toBeVisible();
  await page.getByRole("button", { name: "Copy list" }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole("link", { name: "de", exact: true }).click();
  await expect(page.getByRole("button", { name: "Kopieren" })).toBeVisible();
  expect(copied).toMatch(/Chicken, karahi cut: 2 × about 1 kg = 2 kg\nMutton.*\nTotal: 3 kg$/);
});

test("a new price and photo appear in the shop", async ({ page }) => {
  await openAdmin(page, `/en/admin/products/${await productId("mutton")}`);
  const photo = { name: "photo.png", mimeType: "image/png", buffer: await page.screenshot() };
  await page.locator("input[type=file]").setInputFiles(photo);
  await expect(page.getByText("Replace photo")).toBeVisible();
  await page.getByLabel("Price in €").fill("17,99");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto("/en/shop");
  await expect(page.getByText("€17.99", { exact: true })).toBeVisible();
  const image = page.getByRole("img", { name: "Mutton" });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(360);
});

test("an old product form cannot undo a sold-out mark", async ({ page }) => {
  const path = `/en/admin/products/${await productId("beef")}`;
  await openAdmin(page, path);
  const other = await page.context().newPage();
  await other.goto(path);
  await other.getByRole("switch", { name: "Available" }).first().click();
  await other.getByRole("button", { name: "Save", exact: true }).click();
  await expect(other.getByText("Saved", { exact: true })).toBeVisible();

  await page.getByLabel("Name (English)", { exact: true }).fill("Old name");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/This product was changed on another device/)).toBeVisible();
  await expect(page.getByLabel("Name (English)", { exact: true })).toHaveValue("Old name");
  const { rows } = await db.query("SELECT name_en, available FROM products WHERE slug = 'beef'");
  expect(rows[0]).toEqual({ name_en: "Beef", available: false });
});

test("a chat order survives being logged out in between", async ({ page, context }) => {
  await openAdmin(page, "/en/admin/orders/new");
  await page.getByRole("button", { name: "One more Red lentils" }).click();
  await page.locator("[name=name]").fill(NAME);
  await page.locator("[name=phone]").fill("0151 23456789");
  await page.locator("[name=address]").fill("Musterstraße 1");
  await page.locator("[name=deliveryDayId]").selectOption({ index: 1 });
  await context.clearCookies();
  await page.getByRole("button", { name: /Save order/ }).click();
  await page.getByRole("link", { name: "Go to login" }).click();
  await logIn(page);
  await expect(page.locator("[name=name]")).toHaveValue(NAME);
  await page.getByRole("button", { name: /Save order/ }).click();
  await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
  const orders = await savedOrders();
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ source: "whatsapp_chat", name: NAME });
});

test("a basket with a cut that is now hidden can be repaired", async ({ page }) => {
  const hidden = await optionId("chicken", false);
  await setBasket(page, { [hidden]: 1, [await optionId("mutton")]: 2 });
  await db.query("UPDATE product_options SET hidden = true WHERE id = $1", [hidden]);
  await page.goto("/en/basket");
  await expect(page.getByText("No longer available", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Review order/ })).toBeDisabled();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: /Review order/ })).toBeEnabled();
});

test("closing the next delivery day moves the shop to the one after", async ({ page }) => {
  const banner = page.getByText(/Next delivery:/);
  await page.goto("/en/shop");
  const before = (await banner.textContent())!;
  const day = before.replace(/^.*Next delivery: /, "");

  await openAdmin(page, "/en/admin/delivery");
  const row = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: day, exact: true }),
  });
  await row.getByRole("switch").click();
  await expect(row.getByRole("switch")).not.toBeChecked();

  await page.goto("/en/shop");
  await expect(banner).toBeVisible();
  await expect(banner).not.toHaveText(before);
});

test("all shop rules are on one page", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: "Shop settings" }).click();
  const field = (name: string) => page.locator(`[name=${name}]`);
  const save = page.getByRole("button", { name: "Save" });
  const saved = page.getByText("Saved", { exact: true });
  const values = {
    min_order_cents: "25.00",
    delivery_fee_cents: "2.00",
    free_delivery_from_cents: "50.00",
    max_orders_per_day: "1",
    notice_de: "Keine Lieferung am 1. Januar",
    notice_en: "No delivery on 1 January",
    notice_until: "2030-01-01",
  };
  await field("max_orders_per_day").fill("0");
  await save.click();
  await expect(field("max_orders_per_day")).toHaveAttribute("aria-invalid", "true");
  await expect(saved).toBeHidden();
  for (const [name, value] of Object.entries(values)) await field(name).fill(value);
  await save.click();
  await expect(saved).toBeVisible();
  await page.reload();
  for (const [name, value] of Object.entries(values)) await expect(field(name)).toHaveValue(value);

  await page.goto("/en/admin/delivery");
  await expect(page.getByText("Full. The shop no longer offers this day.")).toHaveCount(1);
  await page.getByRole("link", { name: "Shop settings" }).click();
  await field("free_delivery_from_cents").fill("");
  await save.click();
  await expect(saved).toBeVisible();
  const { rows } = await db.query("SELECT * FROM settings");
  expect(rows[0]).toMatchObject({ min_order_cents: 2500, free_delivery_from_cents: null });
});

const addCustomer = async () => {
  const { rows } = await db.query(
    "INSERT INTO customers (email, name, phone, address) VALUES ('alex@example.com', $1, '+4915123456789', 'Musterstraße 1') RETURNING id",
    [NAME],
  );
  await db.query("UPDATE orders SET customer_id = $1", [rows[0].id]);
  return rows[0].id as number;
};

test("a customer can be found, opened and deleted without leaving traces in addresses", async ({
  page,
}) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await addCustomer();
  await db.query("INSERT INTO customers (email) VALUES ('new@example.com')");
  await openAdmin(page, "/en/admin");
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(decodeURIComponent(request.url())));

  await page.getByRole("link", { name: "Customers" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "@example.com" })).toHaveCount(2);
  const search = async (text: string) => {
    await page.getByLabel("Name, email or phone").fill(text);
    await page.getByRole("button", { name: "Search" }).click();
  };
  await search("nobody");
  await expect(page.getByText("No customers found.")).toBeVisible();
  await search("0151 234");
  await page.getByRole("link", { name: new RegExp(NAME) }).click();
  await expect(page.getByText("alex@example.com")).toBeVisible();
  await expect(page.getByRole("link", { name: /KF-/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/4915123456789",
  );
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL("/en/admin/customers");
  await expect(page.getByText("new@example.com")).toBeVisible();
  await expect(page.getByText("alex@example.com")).toHaveCount(0);
  expect((await savedOrders())[0]).toMatchObject({ customer_id: null, name: NAME });

  for (const address of addresses) {
    expect(address).not.toMatch(/alex|muster|0151|23456789|example\.com/i);
  }
});

for (const locale of ["de", "en"]) {
  test(`every admin screen fits 360 px and is accessible (${locale})`, async ({ page }) => {
    test.setTimeout(60_000);
    await goToReview(page);
    await page.getByRole("button", { name: /Order now/ }).click();
    await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
    const order = (await savedOrders())[0].id;
    await checkPage(page, `/${locale}/admin/login`);
    await openAdmin(page, "/en/admin");
    const product = await productId("chicken");
    await db.query("UPDATE orders SET status = 'confirmed'");
    await db.query(
      "INSERT INTO notifications (order_id, kind, status, attempts) VALUES ($1, 'telegram', 'failed', 6), ($1, 'confirmation_email', 'failed', 6)",
      [order],
    );
    const { rows } = await db.query("SELECT delivery_day_id FROM orders");
    const customer = await addCustomer();
    for (const path of [
      "",
      "/orders",
      `/orders/${order}`,
      "/orders/new",
      "/products",
      `/products/${product}`,
      "/products/new",
      "/delivery",
      "/shop",
      "/customers",
      `/customers/${customer}`,
      `/butcher/${rows[0].delivery_day_id}`,
    ]) {
      await checkPage(page, `/${locale}/admin${path}`);
    }
  });
}
