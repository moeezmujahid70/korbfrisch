import { expect, type Page, test } from "@playwright/test";
import { checkPage, db, fillBasket, openAdmin, resetShop } from "./helpers";

test.beforeEach(resetShop);

const messages = async () => (await db.query("SELECT * FROM messages ORDER BY id")).rows;

async function fillForm(page: Page) {
  await page.getByLabel("Name").fill("Alex Muster");
  await page.getByLabel("Phone number or email").fill("alex@example.com");
  await page.getByLabel("Message").fill("Do you have lamb & rice?");
}

test("a message is sent, read, marked as done and deleted", async ({ page }) => {
  await page.goto("/en/contact");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await fillForm(page);
  await page.getByLabel("Phone number or email").fill("12");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Please enter a phone number or email address")).toBeVisible();
  await page.getByLabel("Phone number or email").fill("alex@example.com");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Thank you! We have your message.")).toBeVisible();

  await openAdmin(page, "/en/admin");
  await page.getByRole("main").getByRole("link", { name: "1 open message" }).click();
  const card = page.getByRole("article");
  await expect(card).toContainText("Do you have lamb & rice?");
  await expect(card.getByRole("link", { name: "alex@example.com" })).toHaveAttribute(
    "href",
    "mailto:alex@example.com",
  );
  await card.getByRole("button", { name: "Mark as done" }).click();
  await expect(card.getByRole("button", { name: "Open again" })).toBeVisible();
  await card.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No messages.")).toBeVisible();
  expect(await messages()).toEqual([]);
});

for (const [app, url] of [
  ["WhatsApp", "https://wa.me/4915100000000"],
  ["Telegram", "https://t.me/korbfrisch"],
]) {
  test(`a message is saved and then opens in ${app}`, async ({ page }) => {
    await db.query("UPDATE settings SET contact_telegram = 'korbfrisch'");
    await page.route(`${url}**`, (route) => route.fulfill({ body: "chat" }));
    await page.goto("/en/contact");
    await expect(page.getByText(/placeholder/)).toHaveCount(0);
    await fillForm(page);
    await page.getByRole("button", { name: `Send on ${app}` }).click();
    await page.waitForURL(`${url}?text=Do%20you%20have%20lamb%20%26%20rice%3F`);
    expect(await messages()).toMatchObject([{ name: "Alex Muster", done: false }]);
  });
}

test("placeholders only exist in the demo", async ({ page }) => {
  await page.goto("/en/contact");
  await expect(page.getByRole("link", { name: "Message us on Telegram" })).toHaveAttribute(
    "href",
    "https://t.me/",
  );
  await expect(page.getByText(/placeholder/)).toBeVisible();
  await db.query("UPDATE settings SET opened_at = now()");
  await page.reload();
  await expect(page.getByRole("link", { name: "Message us on WhatsApp" })).toBeVisible();
  await expect(page.getByText(/Telegram|placeholder/)).toHaveCount(0);
});

test("the Telegram name is entered in the admin panel", async ({ page }) => {
  await openAdmin(page, "/en/admin/info");
  await page.getByLabel("Telegram name").fill("https://t.me/korbfrisch");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(page.getByLabel("Telegram name")).toHaveValue("korbfrisch");
  await page.goto("/en/contact");
  await expect(page.getByRole("link", { name: "Message us on Telegram" })).toHaveAttribute(
    "href",
    "https://t.me/korbfrisch",
  );
});

test("contact is one tap away on every page", async ({ page }) => {
  await fillBasket(page);
  for (const path of ["", "/shop", "/product/mutton", "/basket", "/faq"]) {
    await page.goto(`/en${path}`);
    await page.locator('a[href="/en/contact"]:visible').first().click();
    await expect(page, path).toHaveURL("/en/contact");
  }
});

for (const width of [360, 1280]) {
  test(`contact and inbox fit ${width} px and are accessible`, async ({ page }) => {
    test.setTimeout(40_000);
    await page.setViewportSize({ width, height: 800 });
    await checkPage(page, "/de/contact");
    await checkPage(page, "/en/contact");
    await db.query(
      "INSERT INTO messages (name, contact, text, locale, done) VALUES ('Maximiliane Musterfrau-Beispielhausen', '+4915123456789', repeat('Wort ', 60) || repeat('x', 80), 'de', false), ('Sam', 'sam@example.com', 'Hi', 'en', true)",
    );
    await openAdmin(page, "/de/admin/messages");
    await checkPage(page, "/de/admin/messages");
    await checkPage(page, "/de/admin");
  });
}
