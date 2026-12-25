import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { checkPage, db, goToReview, openAdmin, resetShop } from "./helpers";

test.beforeEach(resetShop);

test("a new order appears in the report and in the file", async ({ page }) => {
  await goToReview(page);
  await page.getByRole("button", { name: /Order now/ }).click();
  await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
  await openAdmin(page, "/en/admin");
  await page.getByRole("link", { name: "Reports" }).click();
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByLabel("Count by").selectOption("ordered");
  await page.getByRole("button", { name: "Show" }).click();
  await page.waitForURL(/by=ordered/);
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  await page.waitForURL(/period=today/);
  await expect(page.getByRole("region", { name: "Sales" }).getByText("€36.76").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Best sellers" }).getByRole("listitem")).toHaveCount(3);

  const waiting = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toMatch(/^korbfrisch-.*\.csv$/);
  const text = await readFile((await file.path())!, "utf8");
  expect(text).toContain("36.76");
  expect(text).not.toContain("Alex");

  await db.query("UPDATE orders SET status = 'cancelled'");
  await page.reload();
  await expect(page.getByRole("region", { name: "Sales" }).getByText("€0.00").first()).toBeVisible();
});

test("a chosen range and other filters are named above the figures", async ({ page }) => {
  await openAdmin(page, "/en/admin/reports");
  await expect(page.getByRole("button", { name: "Filter" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByLabel("From").fill("2027-02-01");
  await page.getByLabel("To", { exact: true }).fill("2027-02-28");
  await page.getByLabel("Payment", { exact: true }).selectOption("false");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "1 February 2027 – 28 February 2027" })).toBeVisible();
  await expect(page.getByText("By delivery day · Unpaid")).toBeVisible();
  await page.goto("/en/admin/reports?period=custom&from=nonsense&status=eaten");
  await expect(page.getByRole("region", { name: "Sales" })).toBeVisible();
});

for (const locale of ["de", "en"]) {
  test(`the report fits 360 px and is accessible (${locale})`, async ({ page }) => {
    await goToReview(page);
    await page.getByRole("button", { name: /Order now/ }).click();
    await expect(page.getByText(/^KF-\d+$/)).toBeVisible();
    await openAdmin(page, `/${locale}/admin/reports?by=ordered`);
    await checkPage(page, `/${locale}/admin/reports?by=ordered`);
  });
}
