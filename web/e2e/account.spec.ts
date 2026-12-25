import { createServer } from "node:http";
import { expect, type Page, test } from "@playwright/test";
import { EMAIL_PORT } from "../playwright.config";
import {
  ADDRESS,
  checkPage,
  db,
  fillBasket,
  fillDetails,
  goToReview,
  NAME,
  resetShop,
  savedOrders,
} from "./helpers";

type Mail = { to: { email: string }[]; subject: string };
const mails: Mail[] = [];
let working = true;
const service = createServer(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  if (working) mails.push(JSON.parse(body));
  response.writeHead(working ? 201 : 500, { "Content-Type": "application/json" }).end("{}");
});

test.beforeAll(() => new Promise<void>((done) => service.listen(EMAIL_PORT, "127.0.0.1", done)));
test.afterAll(() => new Promise<void>((done) => void service.close(() => done())));
test.beforeEach(async () => {
  await resetShop();
  mails.length = 0;
  working = true;
});

// A new address each time, because codes per address are limited.
let count = 0;
const newEmail = () => `alex-${Date.now()}-${count++}@example.com`;

async function enterCode(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("Code")).toBeFocused();
  const mail = mails.at(-1)!;
  expect(mail.to).toEqual([{ email }]);
  await page.getByLabel("Code").fill(/\d{6}/.exec(mail.subject)![0]);
  await page.getByRole("button", { name: "Log in" }).click();
}

async function logIn(page: Page, email = newEmail()) {
  await page.goto("/en/login");
  await enterCode(page, email);
  await expect(page).toHaveURL("/en/account");
  return email;
}

const saveDetails = (email: string) =>
  db.query(
    "UPDATE customers SET name = $2, phone = '+4915123456789', address = $3 WHERE email = $1",
    [email, NAME, ADDRESS],
  );

test("a guest order can be kept in a new account, with the details for next time", async ({
  page,
}) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  const number = await page.getByText(/^KF-\d+$/).textContent();
  await page.getByRole("link", { name: "Save my details" }).click();
  await enterCode(page, newEmail());

  await expect(page).toHaveURL("/en/account");
  await expect(page.getByRole("article")).toContainText(number!);
  await expect(page.getByLabel("Name")).toHaveValue(NAME);
  await expect(page.getByLabel("Dorm or address")).toHaveValue(ADDRESS);
});

test("someone who is logged in finds their details in the order form", async ({ page }) => {
  const email = await logIn(page);
  await saveDetails(email);
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByLabel("Name")).toHaveValue(NAME);
  await expect(page.getByLabel(/^Email/)).toHaveValue(email);
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Save my details" })).toHaveCount(0);
  expect((await savedOrders())[0].customer_id).not.toBeNull();

  await page.goto("/en/account");
  await page.getByRole("article").getByRole("button", { name: "Order again" }).click();
  await expect(page).toHaveURL("/en/basket");
  await expect(page.getByRole("button", { name: /Review order/ })).toBeEnabled();
});

test("logging in from the basket returns to it", async ({ page }) => {
  await fillBasket(page);
  await page.goto("/en/basket");
  await fillDetails(page);
  await page.getByRole("main").getByRole("link", { name: "Log in" }).click();
  await enterCode(page, newEmail());
  await expect(page).toHaveURL("/en/basket");
  await expect(page.getByLabel("Name")).toHaveValue(NAME);
});

test("details can be changed, wrong ones are refused", async ({ page }) => {
  await logIn(page);
  await page.getByLabel("Name").fill(NAME);
  await page.getByLabel("Phone number").fill("12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Please enter a phone number")).toBeVisible();
  await page.getByLabel("Phone number").fill("0151 23456789");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Phone number")).toHaveValue("+4915123456789");
});

test("earlier guest orders with the same email appear after logging in", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  const number = await page.getByText(/^KF-\d+$/).textContent();
  const email = newEmail();
  await db.query("UPDATE orders SET email = $1", [email.toUpperCase()]);
  await logIn(page, email);
  const current = page.getByRole("region", { name: "Current order" });
  await expect(current.getByRole("article")).toContainText(number!);
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("current orders come first, long lists of earlier ones are shortened", async ({ page }) => {
  await logIn(page);
  await expect(page.getByText("No orders yet")).toBeVisible();
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await db.query(
    `INSERT INTO orders (public_code, client_token, source, status, paid, demo, locale, name, phone,
       address, customer_id, delivery_day_id, payment_method, delivery_fee_cents,
       estimated_total_cents)
     SELECT 'copy-' || n, gen_random_uuid(), source, 'delivered', paid, demo, locale, name, phone,
       address, customer_id, delivery_day_id, payment_method, delivery_fee_cents,
       estimated_total_cents
     FROM orders, generate_series(1, 5) n`,
  );
  await page.goto("/en/account");
  const current = page.getByRole("region", { name: "Current order" });
  await expect(current.getByRole("article")).toHaveCount(1);
  const earlier = page.getByRole("region", { name: "Earlier orders" });
  await expect(earlier.getByRole("article")).toHaveCount(3);
  await earlier.getByRole("button", { name: "Show all 5" }).click();
  await expect(earlier.getByRole("article")).toHaveCount(5);
  await expect(earlier.getByRole("article").nth(3)).toBeFocused();
});

test("a further address is saved and chosen when ordering", async ({ page }) => {
  const email = await logIn(page);
  await saveDetails(email);
  await page.reload();
  await page.getByRole("button", { name: "Add another address" }).click();
  const work = page.getByRole("group", { name: "Further address 1" });
  await expect(work.getByLabel("Description")).toBeFocused();
  await work.getByLabel("Description").fill("Work");
  await work.getByLabel("Dorm or address").fill("  ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(work.getByLabel("Dorm or address")).toBeFocused(); // stopped by the browser
  await work.getByLabel("Dorm or address").fill("Arbeitsweg 2");
  await work.getByLabel("Room").fill("3");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await fillBasket(page);
  await page.goto("/en/basket");
  const choice = page.getByRole("group", { name: "Deliver to" });
  await expect(choice.getByRole("radio", { name: /Main address/ })).toBeChecked();
  await expect(page.locator("[name=address]")).toHaveValue(ADDRESS);
  await choice.getByText("Work").click();
  await expect(page.locator("[name=address]")).toHaveValue("Arbeitsweg 2");
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  expect((await savedOrders())[0]).toMatchObject({ address: "Arbeitsweg 2", room: "3" });

  await page.goto("/en/account");
  await page.getByRole("button", { name: "Remove address" }).click();
  await expect(page.getByRole("button", { name: "Add another address" })).toBeFocused();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.goto("/en/basket");
  await expect(page.getByRole("group", { name: "Deliver to" })).toHaveCount(0);
});

test("logging out leaves nothing behind in the browser", async ({ page }) => {
  const email = await logIn(page);
  await saveDetails(email);
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByLabel("Name")).toHaveValue(NAME);
  await page.goto("/en/account");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/en");
  const left = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  for (const text of [NAME, ADDRESS, email, "+49151"]) expect(left).not.toContain(text);
  await page.goto("/en/account");
  await expect(page).toHaveURL("/en/login");
});

test("logging out in one tab also clears the form in another", async ({ page, context }) => {
  await saveDetails(await logIn(page));
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByLabel("Name")).toHaveValue(NAME);
  await context.clearCookies();
  await page.reload();
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("the next person in the same tab never gets the details of the one before", async ({
  page,
  context,
}) => {
  await saveDetails(await logIn(page));
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await page.waitForURL("**/order/*");
  const order = new URL(page.url()).pathname.split("/").pop();
  await context.clearCookies(); // the login ended without logging out

  await page.goto(`/en/login?order=${order}`);
  const second = newEmail();
  await enterCode(page, second);
  await expect(page).toHaveURL("/en/account");
  await expect(page.getByLabel("Name")).toHaveValue("");
  await fillBasket(page);
  await page.goto("/en/basket");
  await expect(page.getByLabel(/^Email/)).toHaveValue(second);
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("the review page does not show details after the login ended", async ({ page, context }) => {
  await saveDetails(await logIn(page));
  await goToReview(page);
  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL("/en/basket");
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("deleting the account asks first and keeps the order", async ({ page }) => {
  await logIn(page);
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await page.goto("/en/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL("/en");
  expect((await db.query("SELECT * FROM customers")).rows).toEqual([]);
  expect(await savedOrders()).toHaveLength(1);
});

test("a wrong code and a broken email service are explained", async ({ page }) => {
  await page.goto("/en/login");
  working = false;
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText("We could not send the email")).toBeVisible();
  working = true;
  await page.getByRole("button", { name: "Send code" }).click();
  // Phones often reload the tab while someone looks into their inbox.
  await expect(page.getByLabel("Code")).toBeVisible();
  await page.reload();
  const right = /\d{6}/.exec(mails.at(-1)!.subject)![0];
  await page.getByLabel("Code").fill(right === "123456" ? "654321" : "123456");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("This code is wrong or has expired")).toBeVisible();
  await page.getByRole("button", { name: "Use another email" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
});

for (const width of [360, 1280]) {
  test(`login and account fit ${width} px and are accessible`, async ({ page }) => {
    test.setTimeout(40_000);
    await page.setViewportSize({ width, height: 800 });
    await checkPage(page, "/de/login");
    await goToReview(page);
    await page.getByRole("button", { name: /Order now/ }).click();
    await expect(page.getByRole("link", { name: "Save my details" })).toBeVisible();
    await checkPage(page, new URL(page.url()).pathname);
    await page.getByRole("link", { name: "Save my details" }).click();
    await enterCode(page, newEmail());
    await expect(page).toHaveURL("/en/account");
    await db.query("UPDATE customers SET addresses = $1", [
      JSON.stringify([
        { label: "Arbeit", address: "Arbeitsweg 2, 90762 Fürth", room: "3" },
        { label: null, address: "Eine ziemlich lange Straße 123, 91054 Erlangen", room: null },
      ]),
    ]);
    await checkPage(page, "/de/account");
    await checkPage(page, "/en/account");
    await fillBasket(page);
    await checkPage(page, "/de/basket");
    await page.emulateMedia({ colorScheme: "dark" });
    await checkPage(page, "/en/account");
    await checkPage(page, "/en/basket");
  });
}
