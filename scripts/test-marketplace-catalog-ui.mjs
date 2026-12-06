import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require(process.argv[2] || "playwright");
const origin = "http://127.0.0.1:3106";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.argv[3],
});
try {
  await mkdir(".migration-private/phase2-ui", { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin)) external.push(r.url());
  });
  await page.goto(`${origin}/?view=dashboard`);
  await page.locator('.seller-test-tools > summary').click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.goto(`${origin}/?view=dashboard`);
  await page.getByRole("heading", { name: "Demo Farm", exact: true }).waitFor();
  const nav = page.getByRole("navigation", { name: "Seller dashboard" });
  for (const name of [
    "Overview",
    "Products",
    "Storefront",
    "Business Profile",
    "Orders",
    "Analytics",
    "Membership",
    "Payment Account",
    "Settings",
    "Help & Support",
  ]) {
    await nav.getByRole("button", { name, exact: true }).click();
    await page.getByRole("heading", { name, exact: true }).waitFor();
  }
  await nav
    .getByRole("button", { name: "Business Profile", exact: true })
    .click();
  await page
    .getByLabel("Representative name (private)", { exact: true })
    .fill("Private demo representative");
  await page
    .getByLabel("Business address (private)", { exact: true })
    .fill("909 Private Test Lane");
  await page
    .getByRole("button", { name: "Submit profile for review", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Submitted for review" })
    .waitFor();
  await nav.getByRole("button", { name: "Products", exact: true }).click();
  await page
    .getByRole("button", { name: "Add a product", exact: true })
    .click();
  await page
    .getByLabel("Product name *", { exact: true })
    .fill("Local test granola");
  await page
    .getByLabel("Category *", { exact: true })
    .selectOption("category-1");
  await page
    .getByLabel("Description *", { exact: true })
    .fill("An independent farm granola for local breakfast tables.");
  await page.getByLabel("Size / net quantity *").fill("400 g");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const photo = await readFile(".migration-private/demo-assets/oats.jpg");
  await page
    .getByLabel("Upload images", { exact: true })
    .setInputFiles({ name: "sample.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByText("Primary image", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByLabel("Ingredients *", { exact: true })
    .fill("Rolled oats, honey.");
  await page
    .getByLabel("Allergens (enter none if applicable) *")
    .fill("Oats; may contain nuts.");
  await page
    .getByLabel("Nutrition facts *")
    .fill("Per 40 g: 160 calories, 4 g protein.");
  await page.getByLabel("Serving size *").fill("40 g");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Available in Canada").check();
  await page.getByLabel("CA price", { exact: true }).fill("12.99");
  await page.getByLabel("CA inventory quantity").fill("25");
  await page.getByLabel("Available in the United States").check();
  await page.getByLabel("US price", { exact: true }).fill("10.50");
  await page.getByLabel("US inventory quantity").fill("15");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Product weight (include unit)").fill("450 g");
  await page.getByLabel("Shelf stable", { exact: true }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Submit for approval", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Submitted for review" })
    .waitFor();
  const get = async () =>
    await (await page.request.get(`${origin}/api/seller/catalog`)).json();
  let d = await get(),
    product = d.entries.find((e) => e.kind === "product");
  assert.deepEqual(
    product.draft.markets.map((m) => [m.currency, m.price_minor]),
    [
      ["CAD", 1299],
      ["USD", 1050],
    ],
  );
  assert.equal(
    (
      await page.request.get(
        `${origin}/api/marketplace/catalog?slug=${product.slug}&country=CA`,
      )
    ).status(),
    404,
  );
  await page.screenshot({
    path: ".migration-private/phase2-ui/product-desktop.png",
    fullPage: true,
  });
  await nav.getByRole("button", { name: "Storefront", exact: true }).click();
  await page
    .getByLabel("About the business", { exact: true })
    .fill("A family-owned independent farm.");
  await page
    .getByLabel("Public location (do not enter a private address)")
    .fill("Toronto, Ontario");
  await page.getByLabel("Local test granola", { exact: true }).check();
  await page
    .getByRole("button", { name: "Submit storefront for approval" })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Submitted for review" })
    .waitFor();
  await page.locator(".seller-test-tools > summary").click();
  await page.getByRole("link", { name: "Admin review", exact: true }).click();
  await page.getByRole("button", { name: "Products", exact: true }).click();
  await page
    .getByRole("button", { name: "Review product", exact: true })
    .click();
  await page
    .getByLabel("Decision", { exact: true })
    .selectOption("corrections");
  await page
    .getByLabel("Explanation for seller", { exact: false })
    .fill("Please confirm the storage instructions.");
  await page.getByRole("button", { name: "Save review decision" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Changes saved." })
    .waitFor();
  await page.goto(`${origin}/?view=dashboard&section=Products`);
  await page.getByRole("button", { name: "Edit / preview" }).click();
  await page
    .getByText("Please confirm the storage instructions.", { exact: false })
    .waitFor();
  await page.getByRole("button", { name: "3. Product details" }).click();
  await page
    .getByLabel("Storage instructions")
    .fill("Store sealed in a cool, dry place.");
  await page.getByRole("button", { name: "6. Review" }).click();
  await page
    .getByRole("button", { name: "Submit for approval", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Submitted for review" })
    .waitFor();
  await page.goto(`${origin}/?view=admin`);
  await page.getByRole("button", { name: "Products", exact: true }).click();
  await page
    .getByRole("button", { name: "Review product", exact: true })
    .click();
  await page.getByLabel("Decision", { exact: true }).selectOption("publish");
  await page.getByRole("button", { name: "Save review decision" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Changes saved." })
    .waitFor();
  await page.getByRole("button", { name: "Storefronts", exact: true }).click();
  await page
    .getByRole("button", { name: "Review storefront", exact: true })
    .click();
  await page.getByLabel("Decision", { exact: true }).selectOption("publish");
  await page.getByRole("button", { name: "Save review decision" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Changes saved." })
    .waitFor();
  d = await get();
  product = d.entries.find((e) => e.kind === "product");
  const store = d.entries.find((e) => e.kind === "storefront");
  const privateProfile = d.entries.find((e) => e.kind === "profile");
  assert.equal(privateProfile.draft.address, "909 Private Test Lane");
  assert.equal(
    (
      await page.request.get(
        `${origin}/api/marketplace/catalog?slug=${privateProfile.slug}&country=CA`,
      )
    ).status(),
    404,
  );
  await page.goto(`${origin}/marketplace/brand/${store.slug}?country=CA`);
  await page
    .getByRole("link", { name: "Local test granola", exact: true })
    .click();
  await page.getByRole("heading", { name: "Local test granola" }).waitFor();
  await page.getByRole("article").getByText("CAD 12.99", { exact: true }).waitFor();
  assert.equal(
    await page.getByText("123 Example Road", { exact: false }).count(),
    0,
  );
  assert.equal(
    await page.getByText("909 Private Test Lane", { exact: false }).count(),
    0,
  );
  assert.equal(
    await page
      .getByText("Private demo representative", { exact: false })
      .count(),
    0,
  );
  await page.screenshot({
    path: ".migration-private/phase2-ui/public-desktop.png",
    fullPage: true,
  });
  await page.goto(`${origin}/?view=dashboard&section=Products`);
  await page.getByRole("button", { name: "Edit / preview" }).click();
  await page
    .getByLabel("Product name *", { exact: true })
    .fill("Unapproved new name");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Changes saved." })
    .waitFor();
  const pub = await (
    await page.request.get(
      `${origin}/api/marketplace/catalog?slug=${product.slug}&country=CA`,
    )
  ).json();
  assert.equal(pub.entry.payload.name, "Local test granola");
  assert.ok(!("draft" in pub.entry));
  await page.setViewportSize({ width: 390, height: 844 });
  for (const section of [
    "Overview",
    "Products",
    "Storefront",
    "Business Profile",
    "Orders",
    "Analytics",
    "Membership",
    "Payment Account",
    "Settings",
    "Help & Support",
  ]) {
    await page.goto(
      `${origin}/?view=dashboard&section=${encodeURIComponent(section)}`,
    );
    await page.getByRole("heading", { name: section, exact: true }).waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
      `${section} mobile overflow`,
    );
    if (section === "Products")
      await page.screenshot({
        path: ".migration-private/phase2-ui/products-mobile.png",
        fullPage: true,
      });
  }
  await page.goto(`${origin}/marketplace/product/${product.slug}?country=US`);
  await page.getByRole("article").getByText("USD 10.50", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
  );
  await page.screenshot({
    path: ".migration-private/phase2-ui/public-mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`${origin}/?view=dashboard`);
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    "Tablet overview overflow",
  );
  await page.screenshot({
    path: ".migration-private/phase2-ui/overview-tablet.png",
    fullPage: true,
  });
  assert.deepEqual(external, []);
  console.log(
    "PASS: all seller sections; product images, CA/USD prices, draft, submission, corrections, approval; storefront publication; private draft isolation; country prices; desktop/mobile; no external requests. Sample records retained for local exploration.",
  );
} finally {
  await browser.close();
}
