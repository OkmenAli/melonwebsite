import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url),
  { chromium } = require(process.argv[2] || "playwright");
const browser = await chromium.launch({
    headless: true,
    executablePath: process.argv[3],
  }),
  origin = "http://127.0.0.1:3106";
try {
  const page = await browser.newPage(),
    errors = [],
    external = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin)) external.push(r.url());
  });
  await mkdir(".migration-private/phase3-ui", { recursive: true });
  const get = async (path) => (await page.request.get(origin + path)).json();
  const ca = await get("/api/marketplace/browse?country=CA"),
    us = await get("/api/marketplace/browse?country=US");
  assert.ok(
    ca.products.some((p) => p.payload.name === "Local test granola"),
    "Run Phase 2 catalog UI test first: seller-created, approved product must be discoverable.",
  );
  const product = ca.products.find(p => p.payload.name === "Local test granola");
  assert.equal(product.payload.markets[0].price_minor,1299);
  assert.equal(us.products.find(p=>p.id===product.id).payload.markets[0].price_minor,1050);
  assert.ok(!ca.products.some(p=>p.slug.startsWith("sample-")));
  assert.equal((await get("/api/marketplace/browse?country=CA&q=not-a-real-product")).total,0);
  const sorted = await get("/api/marketplace/browse?country=CA&sort=price_asc");
  const prices = sorted.products.map((p) => p.payload.markets[0].price_minor);
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );
  for (const [size, width, height] of [
    ["desktop", 1440, 1000],
    ["mobile", 390, 844],
    ["tablet", 768, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    for (const [name, path] of [
      ["marketplace", "/marketplace?country=CA"],
      ["category", "/marketplace/category/category-1?country=CA"],
      ["product", "/marketplace/product/"+product.slug+"?country=CA"],
      ["storefront", "/marketplace/brand/"+product.store_slug+"?country=CA"],
      ["search", "/marketplace?country=US&q=granola"],
    ]) {
      await page.goto(origin + path);
      await page.locator(".melon-shop").waitFor();
      await page.locator(".shop-header img").waitFor();
      await page.evaluate(async () => {
        for (const image of document.images) image.loading = "eager";
        await Promise.all(
          [...document.images].map((i) =>
            i.complete
              ? Promise.resolve()
              : new Promise((r) => {
                  i.onload = r;
                  i.onerror = r;
                }),
          ),
        );
      });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
        `${name} ${size} overflow`,
      );
      assert.deepEqual(
        await page
          .locator("img")
          .evaluateAll((images) =>
            images.filter((i) => !i.naturalWidth).map((i) => i.src),
          ),
        [],
      );
      await page.screenshot({
        path: `.migration-private/phase3-ui/${name}-${size}.png`,
        fullPage: true,
      });
    }
  }
  await page.goto(origin + "/marketplace?country=CA");
  await page
    .getByLabel("Marketplace country", { exact: true })
    .selectOption("US");
  await page.waitForURL(/country=US/);
  await page.locator(".melon-shop").waitFor();
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem("melon-marketplace-country"),
    ),
    "US",
  );
  const search = page.getByRole("search");
  await search.getByLabel("Search marketplace").fill("granola");
  await search.getByRole("button",{name:"Search",exact:true}).click();
  await page.getByRole("heading",{name:"Results for “granola”"}).waitFor();
  assert.equal(await page.locator(".shop-filters").count(),0);
  assert.equal(await page.locator(".shop-categories").count(),0);
  await page.goto(origin + "/marketplace/product/" + product.slug + "?country=US");
  await page.getByRole("article").getByRole("heading",{name:"Local test granola",exact:true}).waitFor();
  await page
    .locator("#waitlist input[name=email]")
    .fill("local-customer@example.com");
  await page.locator("#waitlist input[name=consent]").check();
  await page.locator("#waitlist button[type=submit]").click();
  await page
    .getByText(
      "You're on the list! We'll let you know when Melon Marketplace launches.",
      { exact: true },
    )
    .waitFor();
  let records = await get("/api/admin/marketplace-waitlist");
  assert.equal(records.total, 1);
  assert.equal(records.records[0].country, "US");
  assert.ok(records.records[0].consentAt);
  const link = await page
      .getByRole("link", { name: "unsubscribe link" })
      .getAttribute("href"),
    token = decodeURIComponent(link.split("#")[1]);
  const response = await page.request.post(
    origin + "/api/marketplace-waitlist/unsubscribe",
    { headers: { Origin: origin }, data: { token } },
  );
  assert.equal(response.status(), 200);
  const challenge = await get("/api/marketplace-waitlist");
  await page.request.post(origin + "/api/marketplace-waitlist", {
    headers: { Origin: origin },
    data: {
      email: "local-customer@example.com",
      country: "US",
      consent: true,
      website: "",
      challenge: challenge.challenge,
      role: "buyer",
    },
  });
  records = await get("/api/admin/marketplace-waitlist");
  assert.equal(records.total, 1);
  assert.ok(records.records[0].unsubscribedAt);
  await page.goto(origin + "/?view=admin");
  await page
    .getByRole("button", { name: "Marketplace content", exact: true })
    .click();
  await page.getByRole("heading", { name: "Canada", exact: true }).waitFor();
  await page.screenshot({
    path: ".migration-private/phase3-ui/admin-content.png",
    fullPage: true,
  });
  const adminData=await get("/api/admin/catalog");
  const caForm=page.locator("form").filter({has:page.getByRole("heading",{name:"Canada",exact:true})});
  await caForm.getByLabel("Homepage headline").fill("Discover independent makers");
  await caForm.getByRole("button",{name:"Save homepage",exact:true}).click();
  await page.getByRole("status").filter({hasText:"Changes saved."}).waitFor();
  assert.equal((await get("/api/marketplace/browse?country=CA")).content.title,"Discover independent makers");
  const usForm=page.locator("form").filter({has:page.getByRole("heading",{name:"United States",exact:true})});
  await usForm.getByLabel("Marketplace visible in this country").uncheck();
  const saveResponse=page.waitForResponse(r=>r.url().endsWith("/api/admin/catalog")&&r.request().method()==="POST");
  await usForm.getByRole("button",{name:"Save homepage",exact:true}).click();await saveResponse;
  assert.equal((await get("/api/marketplace/browse?country=US")).total,0);
  for(const content of adminData.content)await page.request.post(origin+"/api/admin/catalog",{headers:{Origin:origin},data:{action:"homepage",content}});
  await page.getByRole("button",{name:"Products",exact:true}).click();
  const featureResponse=page.waitForResponse(r=>r.url().endsWith("/api/admin/catalog")&&r.request().method()==="POST");
  await page.getByLabel("Featured on marketplace").click();await featureResponse;
  await page.waitForFunction(()=>Array.from(document.querySelectorAll("label")).some(label=>label.textContent?.includes("Featured on marketplace")&&label.querySelector("input")?.checked));
  assert.ok((await get("/api/marketplace/browse?country=CA")).featured.some(p=>p.payload.name==="Local test granola"));
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "PASS: seller-created approved product discovered; country switching/prices; search and removed filter/category controls; storefronts; waitlist save/duplicate/consent/unsubscribe; admin content; desktop/tablet/mobile screenshots; no external requests.",
  );
} finally {
  await browser.close();
}
