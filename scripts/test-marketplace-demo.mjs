import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require(process.argv[2] || "playwright");
const origin = "http://127.0.0.1:3106";
const browser = await chromium.launch({
  headless: true,
  ...(process.argv[3] ? { executablePath: process.argv[3] } : {}),
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const external = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(origin)) external.push(r.url());
  });
  await page.goto(origin);
  await page.locator('.seller-test-tools > summary').click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("button", { name: "Create account",exact:true }).waitFor();
  assert.equal(await page.locator("input[type=password]").count(), 2);
  await page.getByRole("button", { name: "Create account",exact:true }).click();
  await page
    .getByRole("heading", { name: "Your business application" })
    .waitFor();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.getByText("Draft saved. You can return to it later.").waitFor();
  await page
    .getByRole("button", { name: "5. Review and submit", exact: true })
    .click();
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Submit application", exact: true })
    .click();
  await page.getByText("submitted", { exact: true }).waitFor();
  await page.locator('.seller-test-tools > summary').click();
  await page.getByRole("link", { name: "Admin review",exact:true }).click();
  await page
    .getByRole("button", { name: "Business applications", exact: true })
    .click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page
    .getByRole("region", { name: "Application review" })
    .locator("select[name=status]")
    .selectOption("approved");
  await page
    .getByRole("button", { name: "Save decision", exact: true })
    .click();
  await page.getByText("Changes saved.").waitFor();
  await page.locator('.seller-test-tools > summary').click();
  await page
    .getByRole("link", { name: "Application status", exact: true })
    .click();
  await page.getByText("approved", { exact: true }).waitFor();
  await page
    .getByRole("link", { name: "Open seller dashboard", exact: true })
    .click();
  await page.getByRole("heading", { name: "Demo Farm", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Business Profile", exact: true })
    .click();
  await page.screenshot({
    path: ".migration-private/phase1-ui/interactive-demo-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const view of [
    "register",
    "login",
    "application",
    "status",
    "dashboard",
    "admin",
    "recover",
  ]) {
    // A submitted application correctly opens status instead of permitting edits.
    await page.goto(`${origin}/?view=${view}`);
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
      `${view} mobile overflow`,
    );
  }
  assert.deepEqual(external, []);
  const forbidden = await page.request.post(`${origin}/api/demo/reset`, {
    headers: { Origin: "https://example.invalid" },
  });
  assert.equal(forbidden.status(), 403);
  await page.goto(origin);
  await page.locator('.seller-test-tools > summary').click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("button", { name: "Create account",exact:true }).waitFor();
  await page.screenshot({
    path: ".migration-private/phase1-ui/interactive-demo-mobile.png",
    fullPage: true,
  });
  console.log(
    "PASS: demo registration with prefilled sample credentials, draft save, submission, admin approval, status, dashboard, mobile navigation, no external requests and cross-origin denial. Demo reset for user.",
  );
} finally {
  await browser.close();
}
