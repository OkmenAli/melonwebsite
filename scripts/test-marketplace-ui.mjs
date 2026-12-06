import { createRequire } from "node:module";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const { chromium } = require(process.argv[2] || "playwright");
const directory = resolve(".migration-private/phase1-ui");
await mkdir(directory, { recursive: true });
const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import AuthForm from './components/marketplace/AuthForm';import ApplicationForm from './components/marketplace/ApplicationForm';import Admin from './components/marketplace/AdminMarketplace';import Country from './components/marketplace/CountrySelector';import Waitlist from './components/waitlist/MarketplaceWaitlist';const mode=new URLSearchParams(location.search).get('view');createRoot(document.getElementById('root')).render(<main className="container-page py-12">{mode==='application'?<ApplicationForm/>:mode==='admin'?<Admin enabled/>:mode==='country'?<><Country/><Waitlist sellerRegistration/></>:<AuthForm mode={mode||'register'} enabled/>}</main>);`;
const bundle = await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
  bundle: true,
  write: false,
  platform: "browser",
  jsx: "automatic",
  plugins: [
    {
      name: "next-test-navigation",
      setup(b) {
        b.onResolve({ filter: /^next\/(navigation|link)$/ }, (a) => ({
          path: a.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({
          contents: a.path.endsWith("link")
            ? `import React from 'react';export default function Link(props){return React.createElement('a',props)}`
            : `const router={push:p=>{window.testNavigation=p},replace:p=>{window.testNavigation=p},refresh:()=>{}};export const useRouter=()=>router;`,
          loader: "js",
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
});
const files = await readdir(".next/static/chunks");
const css = await Promise.all(
  files
    .filter((f) => f.endsWith(".css"))
    .map((f) => readFile(`.next/static/chunks/${f}`, "utf8")),
);
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css.join("\n")}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`;
const server = createServer(async (req, res) => {
  const assets={"/images/melon-wordmark.png":["public/images/melon-wordmark.png","image/png"],"/images/seller-market.jpg":["public/images/seller-market.jpg","image/jpeg"]};
  if(assets[req.url]){res.setHeader('Content-Type',assets[req.url][1]);return res.end(await readFile(assets[req.url][0]));}
  res.setHeader(
    "Content-Type",
    req.url === "/fixture.js" ? "text/javascript" : "text/html",
  );
  res.end(req.url === "/fixture.js" ? bundle.outputFiles[0].text : html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.argv[3]?{executablePath:process.argv[3]}:{}) });
const app = {
  id: "11111111-1111-4111-8111-111111111111",
  version: 2,
  status: "draft",
  country: "CA",
  details: {
    businessName: "Test Farm",
    businessType: "Farm",
    representativeName: "Test Owner",
    position: "Owner",
    email: "owner@example.com",
    phone: "4165550100",
    country: "CA",
    address: "123 Test Road",
    address2: "",
    city: "Toronto",
    region: "ON",
    postalCode: "M5V1A1",
    description: "A small local farm.",
    website: "",
    social: "",
    certifications: ["Organic"],
    otherCertification: "",
    shipsTo: ["CA"],
  },
  created_at: "2026-12-04T12:00:00Z",
  review_message: "",
  logo_path: null,
};
const errors = [];
try {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (e) => errors.push(e.message));
    let saved = null;
    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      let data = {};
      if (url.pathname === "/api/seller/application") {
        if (req.method() === "POST") {
          saved = req.postDataJSON();
          data = {
            application: {
              ...app,
              version: 3,
              status: saved.submit ? "submitted" : "draft",
            },
          };
        } else
          data = {
            application: app,
            name: "Test Owner",
            email: "owner@example.com",
          };
      } else if (url.pathname === "/api/seller/auth")
        data = { message: "Check your email to verify your account." };
      else if (url.pathname === "/api/marketplace-country")
        data = { suggested: "CA" };
      else if (url.pathname === "/api/marketplace-waitlist")
        data = { challenge: "fixture" };
      else if (url.pathname === "/api/admin/marketplace")
        data = {
          applications: [{ ...app, status: "submitted" }],
          total: 1,
          page: 1,
          settings: [
            {
              country: "CA",
              currency: "CAD",
              monthly_minor: null,
              annual_minor: null,
              commission_bps: 200,
              free_months: 3,
              launch_at: null,
            },
          ],
        };
      else if (url.pathname === "/api/admin/marketplace-waitlist")
        data = {
          records: [],
          total: 0,
          page: 1,
          totals: { all: 0, buyer: 0, seller: 0 },
        };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    });
    for (const view of [
      "register",
      "login",
      "recover",
      "application",
      "admin",
      "country",
    ]) {
      await page.goto(`${origin}/?view=${view}`);
      await page.waitForTimeout(250);
      if (view === "application") {
        await page.getByText("Business name *", { exact: true }).waitFor();
        await page
          .getByRole("button", { name: "Save draft", exact: true })
          .click();
        await page
          .getByText("Draft saved. You can return to it later.")
          .waitFor();
        assert.equal(saved.submit, false);
        await page
          .getByRole("button", { name: "5. Review and submit", exact: true })
          .click();
        await page.getByRole("checkbox").check();
        await page
          .getByRole("button", { name: "Submit application", exact: true })
          .click();
        await page.waitForFunction(
          () => window.testNavigation === "/seller/application-status",
        );
        assert.equal(saved.terms, true);
        assert.equal(saved.submit, true);
      }
      if (view === "admin") {
        await page
          .getByRole("button", { name: "Business applications", exact: true })
          .click();
        await page.getByRole("button", { name: "Review", exact: true }).click();
        await page
          .getByText("Certifications are self-reported, not verified by Melon.")
          .waitFor();
      }
      if (view === "country") {
        await page.locator("#marketplace-country").selectOption("US");
        assert.equal(
          await page.locator("select[name=country]").inputValue(),
          "US",
        );
        await page.reload();
        assert.equal(
          await page.locator("#marketplace-country").inputValue(),
          "US",
        );
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, `${view} overflow at ${viewport.width}`);
      await page.screenshot({
        path: resolve(directory, `${view}-${viewport.width}.png`),
        fullPage: true,
      });
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: desktop/mobile form layouts, draft and submit interactions, admin review and country persistence (mock API fixtures; no hosted writes).",
  );
  await writeFile(
    resolve(directory, "README.txt"),
    "Component screenshots use explicit mock API fixtures, not real customer data. Auth email delivery and hosted authorization remain release checks.\n",
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
