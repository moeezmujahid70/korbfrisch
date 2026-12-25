import { expect, test } from "@playwright/test";
import { checkPage, db, goToReview, openAdmin, optionId, productId, resetShop, setBasket, setHalal } from "./helpers";

test.beforeEach(resetShop);

const order = async (page: import("@playwright/test").Page) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
};

test("a product suggests what goes well with it, and so does the basket", async ({ page }) => {
  await page.goto("/en/product/mutton");
  const matches = page.getByRole("region", { name: "Goes well with" });
  await matches.getByRole("button", { name: "Add Biryani masala" }).click();
  await expect(matches.getByRole("button", { name: "One more Biryani masala" })).toBeVisible();

  await setBasket(page, { [await optionId("mutton")]: 1, [await optionId("biryani-masala")]: 1 });
  await page.goto("/en/basket");
  await expect(matches.getByRole("article")).toHaveCount(1);
  await matches.getByRole("button", { name: "Add Basmati rice" }).click();
  await expect(matches).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Review order · €33.77/ })).toBeVisible();
});

test("the last order can be repeated without what is sold out", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("region", { name: "Order again" })).toHaveCount(0);
  await order(page);
  expect(await page.evaluate(() => localStorage.getItem("korbfrisch.last"))).toMatch(
    /^\{("\d+":\d+,?)+\}$/,
  );
  await db.query("UPDATE products SET available = false WHERE slug = 'mutton'");
  await page.goto("/en");
  const again = page.getByRole("region", { name: "Order again" });
  await expect(again.getByText("2 × Chicken, karahi cut")).toBeVisible();
  await expect(again.getByText("Sold out")).toBeVisible();
  await again.getByRole("button", { name: "Add to basket" }).click();
  await page.waitForURL("**/en/basket");
  await expect(page.getByText("Chicken, karahi cut")).toBeVisible();
  await expect(page.getByText("Mutton, curry cut")).toHaveCount(0);
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: "Popular products" })).toBeVisible();
  await expect(again).toHaveCount(0);
});

test("pages without facts are neither linked nor reachable", async ({ page }) => {
  await page.goto("/en");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Delivery & payment" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Halal & origin" })).toHaveCount(0);
  expect((await page.goto("/en/halal"))?.status()).toBe(404);
  await page.goto("/en/faq");
  await expect(page.getByText("Where does the meat come from?")).toHaveCount(0);
});

test("details from the admin panel appear in the shop", async ({ page }) => {
  await openAdmin(page, "/en/admin/info");
  await page.locator("[name=phone]").fill("12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[name=phone]")).toHaveAttribute("aria-invalid", "true");
  await page.locator("[name=phone]").fill("0911 1234567");
  await page.locator("[name=email]").fill("hello@example.com");
  await page.locator("[name=halal_de]").fill("Von der Metzgerei Muster.");
  await page.locator("[name=halal_en]").fill("From Muster butchers.");
  await page.locator("[name=halal_valid_until]").fill("2099-03-01");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.locator("[type=file]").setInputFiles("public/preview-en.png");
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();

  await page.goto("/en");
  await page.getByRole("contentinfo").getByRole("link", { name: "Halal & origin" }).click();
  await expect(page.getByText("From Muster butchers.")).toBeVisible();
  await expect(page.getByText("Valid until 1 March 2099")).toBeVisible();
  await expect(page.getByRole("img", { name: "Halal certificate" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("link", { name: "Contact" }).click();
  await expect(page.getByRole("link", { name: /\+49 911 1234567/ })).toHaveAttribute(
    "href",
    "tel:+499111234567",
  );
  await expect(page.getByRole("link", { name: /hello@example.com/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
    "href",
    "https://wa.me/4915100000000",
  );
});

test("an expired certificate takes the halal page down and Today says so", async ({ page }) => {
  await setHalal("2020-01-01");
  expect((await page.goto("/en/halal"))?.status()).toBe(404);
  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: "Update halal details" }).click();
  await expect(page.locator("[name=halal_valid_until]")).toHaveValue("2020-01-01");
});

test("matching products are chosen in the admin panel", async ({ page }) => {
  await openAdmin(page, `/en/admin/products/${await productId("red-lentils")}`);
  await page.getByText("Goes well with", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Basmati rice" }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.goto("/en/product/red-lentils");
  await expect(
    page.getByRole("article").getByRole("link", { name: "Basmati rice" }),
  ).toBeVisible();
});

test("a shared link has a title, a text and a picture", async ({ page, request, baseURL }) => {
  const meta = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute("content");
  await page.goto("/de/product/mutton");
  expect(await meta("title")).toBe("Hammelfleisch · Korbfrisch");
  expect(await meta("description")).toBe("Gemischte Stücke mit Knochen");
  expect(await meta("image")).toBe(`${baseURL}/preview-de.png`);
  const picture = await request.get((await meta("image"))!);
  expect(picture.headers()["content-type"]).toBe("image/png");
  expect((await picture.body()).length).toBeLessThan(300_000);
  await page.goto("/en");
  expect(await meta("title")).toBe("Korbfrisch: halal meat in Nuremberg, Fürth and Erlangen");
});

for (const locale of ["de", "en"]) {
  test(`the information pages fit 360 px and are accessible (${locale})`, async ({ page }) => {
    test.setTimeout(45_000);
    await order(page);
    await setHalal("2099-03-01");
    for (const path of ["", "/delivery", "/faq", "/halal", "/contact", "/basket"]) {
      await checkPage(page, `/${locale}${path}`);
    }
    await openAdmin(page, `/${locale}/admin/info`);
    await checkPage(page, `/${locale}/admin/info`);
  });
}

test("the shop shows the notice in the right language, and long words fit", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("note")).toHaveCount(0);
  await db.query("UPDATE settings SET notice_de = 'Keine Lieferung', notice_en = 'No <b>delivery</b>'");
  await page.goto("/de/basket");
  await expect(page.getByRole("note")).toHaveText("Keine Lieferung");
  await page.goto("/en");
  await expect(page.getByRole("note")).toHaveText("No <b>delivery</b>");
  await db.query("UPDATE settings SET notice_en = repeat('x', 200)");
  await checkPage(page, "/en");
});

test("the information pages mention free delivery only when there is any", async ({ page }) => {
  const free = page.getByText("Free delivery from €50.00");
  for (const path of ["/en", "/en/delivery", "/en/faq"]) {
    await db.query("UPDATE settings SET free_delivery_from_cents = NULL");
    await page.goto(path);
    await expect(page.getByText(/Free delivery/)).toHaveCount(0);
    await db.query("UPDATE settings SET free_delivery_from_cents = 5000");
    await page.goto(path);
    if (path.endsWith("faq")) await page.getByText("What does delivery cost?").click();
    await expect(free).toBeVisible();
  }
});
