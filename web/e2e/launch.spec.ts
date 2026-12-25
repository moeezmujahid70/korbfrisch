import { expect, test } from "@playwright/test";
import { checkPage, db, fillBasket, openAdmin, resetShop } from "./helpers";

test.beforeEach(resetShop);

const publish = (...kinds: string[]) =>
  db.query(
    "INSERT INTO legal_pages (kind, text_de, text_en, published) SELECT unnest($1::text[]), '## Angaben' || chr(10) || 'Muster', '## Details' || chr(10) || 'Example', true",
    [kinds],
  );

test("a legal page is written from the draft and then linked everywhere", async ({ page }) => {
  expect((await page.goto("/en/legal/imprint"))?.status()).toBe(404);
  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: "Launch checklist" }).click();
  await page.getByRole("link", { name: /Imprint/ }).click();
  await page.getByRole("button", { name: "Insert the draft" }).click();
  await expect(page.getByText(/open points/).first()).toBeVisible();
  await page.getByRole("switch", { name: "Published" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/still has points in/)).toBeVisible();
  await page.locator("[name=text_de]").fill("## Kontakt\nMusterfirma");
  await page.locator("[name=text_en]").fill("## Contact\nExample company");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  await fillBasket(page);
  for (const path of ["", "/shop", "/product/mutton", "/basket", "/faq"]) {
    await page.goto(`/en${path}`);
    await expect(page.getByRole("link", { name: "Imprint" }), path).toHaveCount(1);
  }
  await page.getByRole("link", { name: "Imprint" }).click();
  await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
  await expect(page.getByText("Example company")).toBeVisible();
});

test("the checklist names what is missing and keeps the shop closed", async ({ page }) => {
  await openAdmin(page, "/en/admin/launch");
  await expect(page.getByRole("button", { name: "Open the shop" })).toBeDisabled();
  const check = page.getByRole("checkbox", { name: /Real prices/ });
  await check.click();
  await expect(check).toBeChecked();
  await page.reload();
  await expect(check).toBeChecked();
  await page.getByRole("link", { name: /Basmati rice/ }).click();
  await page.getByText("More details").click();
  for (const field of ["ingredients", "allergens", "storage", "producer"]) {
    for (const locale of ["de", "en"]) await page.locator(`[name=${field}_${locale}]`).fill("Known");
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.goto("/en/admin/launch");
  await expect(page.getByRole("link", { name: /Red lentils/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Basmati rice/ })).toHaveCount(0);
  await page.goto("/en/product/basmati-rice");
  await expect(page.getByText("Producer")).toBeVisible();
});

test("an open shop has no demo notice and can be closed again", async ({ page }) => {
  await db.query("UPDATE settings SET opened_at = now()");
  await page.goto("/en");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^Demo/)).toHaveCount(0);
  await expect(page.locator("meta[name=robots]")).toHaveCount(0);
  await openAdmin(page, "/en/admin/launch");
  await page.getByRole("button", { name: "Close the shop" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close the shop" }).click();
  await expect(page.getByRole("button", { name: "Open the shop" })).toBeVisible();
  await page.goto("/en");
  await expect(page.getByText(/^Demo/)).toBeVisible();
});

for (const locale of ["de", "en"]) {
  test(`checklist and legal pages fit 360 px and are accessible (${locale})`, async ({ page }) => {
    test.setTimeout(45_000);
    await publish("imprint", "privacy", "terms", "returns");
    await fillBasket(page);
    for (const path of ["", "/legal/privacy", "/product/mutton", "/basket"]) {
      await checkPage(page, `/${locale}${path}`);
    }
    await openAdmin(page, `/${locale}/admin/launch`);
    await checkPage(page, `/${locale}/admin/launch`);
    await checkPage(page, `/${locale}/admin/legal/terms`);
  });
}
