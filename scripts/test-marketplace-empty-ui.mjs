import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.argv[2] || "playwright");
const browser = await chromium.launch({ headless: true, executablePath: process.argv[3] });
try {
  const page = await browser.newPage();
  for (const country of ["CA", "US"]) {
    await page.goto(`http://127.0.0.1:3106/marketplace?country=${country}`);
    await page.locator(".shop-header").waitFor();
    const response = await page.request.get(`http://127.0.0.1:3106/api/marketplace/browse?country=${country}`);
    const data = await response.json();
    assert.equal(data.total, 0);
    for (const key of ["products", "featured", "recent", "businesses", "producers"]) assert.equal(data[key].length, 0);
    for (const selector of [".shop-filters", ".shop-categories", ".shop-category-grid", ".shop-product", ".shop-business-grid", ".shop-sample", "#browse"]) assert.equal(await page.locator(selector).count(), 0);
    assert.ok(await page.locator(".shop-sell-band").getByRole("link", { name: "Become a Seller", exact: true }).isVisible());
    assert.equal(await page.locator("#waitlist").count(), 1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("PASS: CA/US marketplace starts empty; no sample listings, category navigation or filters; seller access and waitlist retained; mobile fits.");
} finally {
  await browser.close();
}
