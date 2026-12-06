import { createRequire } from "node:module";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import {
  applicationSchema,
  canTransition,
  validateSubmission,
  emptyApplication,
} from "../lib/marketplace/phase1.ts";
import { sanitizeLogo, maxLogoBytes } from "../lib/marketplace/logo.ts";
import { catalogDemo } from "./marketplace-catalog-demo.mjs";
// Deliberately standalone: never loads environment files, Supabase or admin secrets.
if (process.env.VERCEL || process.env.NODE_ENV === "production")
  throw new Error("This demo may only run locally.");
const port = Number(process.argv[2] || 3106);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid local port.");
const origin = `http://127.0.0.1:${port}`;
const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const result = await build({
  stdin: {
    contents: `import React from 'react';import{createRoot}from'react-dom/client';import Preview from './components/marketplace/demo/Preview';createRoot(document.getElementById('root')).render(<Preview/>);`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "browser",
  jsx: "automatic",
  plugins: [
    {
      name: "local-demo-navigation",
      setup(b) {
        b.onResolve({ filter: /^next\/(navigation|link)$/ }, (a) => ({
          path: a.path,
          namespace: "demo",
        }));
        b.onLoad({ filter: /.*/, namespace: "demo" }, (a) => ({
          loader: "js",
          resolveDir: process.cwd(),
          contents: a.path.endsWith("link")
            ? `import React from 'react';export default function Link(props){return React.createElement('a',props)}`
            : `const router={push:p=>location.assign(p),replace:p=>location.replace(p),refresh:()=>{}};export const useRouter=()=>router;`,
        }));
      },
    },
  ],
});
const cssFiles = await readdir(".next/static/chunks");
const css = (
  await Promise.all(
    cssFiles
      .filter((f) => f.endsWith(".css"))
      .map((f) => readFile(`.next/static/chunks/${f}`, "utf8")),
  )
).join("\n");
const html = `<!doctype html><html lang="en"><head><title>Melon Marketplace - local demo</title><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/demo.js"></script></body></html>`;
const catalog = catalogDemo();
let application, logo, settings;
function reset() {
  catalog.reset();
  application = {
    id: "11111111-1111-4111-8111-111111111111",
    user_id: "22222222-2222-4222-8222-222222222222",
    version: 1,
    status: "draft",
    country: "CA",
    created_at: new Date().toISOString(),
    review_message: "",
    logo_path: null,
    details: {
      ...emptyApplication,
      businessName: "Demo Farm",
      businessType: "Farm",
      representativeName: "Demo Seller",
      position: "Owner",
      email: "seller@example.com",
      phone: "4165550100",
      address: "123 Example Road",
      city: "Toronto",
      region: "Ontario",
      postalCode: "M5V 1A1",
      description: "A small farm growing fresh food for our local community.",
      certifications: ["Organic"],
      shipsTo: ["CA"],
    },
  };
  logo = null;
  settings = ["CA", "US"].map((country) => ({
    country,
    currency: country === "CA" ? "CAD" : "USD",
    monthly_minor: null,
    annual_minor: null,
    commission_bps: 200,
    free_months: 3,
    launch_at: null,
  }));
}
reset();
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  const json = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  if (req.headers.host !== `127.0.0.1:${port}`)
    return json({ error: "Local demo only." }, 403);
  if (req.method !== "GET" && req.headers.origin !== origin)
    return json({ error: "Request not allowed." }, 403);
  const url = new URL(req.url, origin);
  const path = url.pathname;
  try {
    if (path === "/demo.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(result.outputFiles[0].text);
    }
    const publicAssets = {
      "/images/melon-wordmark.png": [
        "public/images/melon-wordmark.png",
        "image/png",
      ],
      "/images/seller-market.jpg": [
        "public/images/seller-market.jpg",
        "image/jpeg",
      ],
    };
    if (publicAssets[path]) {
      res.setHeader("Content-Type", publicAssets[path][1]);
      return res.end(await readFile(publicAssets[path][0]));
    }
    let body = {};
    let bytes = Buffer.alloc(0);
    if (req.method === "POST") {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (
          size >
          (["/api/seller/logo", "/api/seller/catalog/media"].includes(path)
            ? maxLogoBytes
            : 60000)
        )
          return json({ error: "Request too large." }, 413);
        chunks.push(chunk);
      }
      bytes = Buffer.concat(chunks);
      if (
        !["/api/seller/logo", "/api/seller/catalog/media"].includes(path) &&
        bytes.length
      )
        body = JSON.parse(bytes.toString("utf8"));
    }
    if (await catalog.handle({ path, url, req, res, json, body, bytes }))
      return;
    if (path === "/api/demo/reset") {
      if (req.method !== "POST") return json({ error: "Use POST." }, 405);
      reset();
      return json({ ok: true });
    }
    if (path === "/api/demo/state") return json({ application });
    if (path === "/api/seller/auth") {
      if (req.method !== "POST") return json({ error: "Use POST." }, 405);
      if (body.action === "register") {
        application.details.representativeName = String(
          body.name || "Demo Seller",
        ).slice(0, 160);
        application.details.email = String(
          body.email || "seller@example.com",
        ).slice(0, 254);
        return json({ redirect: "/seller/apply" });
      }
      if (body.action === "login")
        return json({ redirect: "/seller/application-status" });
      if (body.action === "logout") return json({ redirect: "/seller/login" });
      return json({
        message:
          "Demo only: no email was sent and no password was changed. You can use the page links above to continue.",
      });
    }
    if (path === "/api/seller/application") {
      if (req.method === "GET")
        return json({
          application,
          name: application.details.representativeName,
          email: application.details.email,
        });
      const parsed = applicationSchema.safeParse(body.details);
      if (!parsed.success)
        return json({ error: "Check your business details and links." }, 422);
      if (
        body.version !== application.version ||
        !["draft", "additional_information_required"].includes(
          application.status,
        )
      )
        return json(
          { error: "Application changed. Reload or reset the demo." },
          409,
        );
      const issue = body.submit ? validateSubmission(parsed.data) : null;
      if (issue || (body.submit && !body.terms))
        return json(
          { error: issue || "Accept the terms before submitting." },
          422,
        );
      application = {
        ...application,
        details: parsed.data,
        country: parsed.data.country,
        version: application.version + 1,
        status: body.submit ? "submitted" : application.status,
        submitted_at: body.submit
          ? new Date().toISOString()
          : application.submitted_at,
        updated_at: new Date().toISOString(),
      };
      return json({ application });
    }
    if (path === "/api/seller/logo") {
      if (req.method === "GET") {
        if (!logo) return json({ error: "No demo logo uploaded." }, 404);
        res.setHeader("Content-Type", "image/png");
        return res.end(logo);
      }
      if (Number(req.headers["x-application-version"]) !== application.version)
        return json({ error: "Reload your demo draft." }, 409);
      logo = await sanitizeLogo(bytes, req.headers["content-type"]);
      application.logo_path = "local-demo-only.png";
      application.version++;
      return json({ version: application.version });
    }
    if (path === "/api/admin/marketplace") {
      if (req.method === "POST") {
        if (body.action === "review") {
          if (
            body.id !== application.id ||
            body.version !== application.version ||
            !canTransition(application.status, body.status)
          )
            return json(
              { error: "Refresh and choose an available decision." },
              409,
            );
          if (
            [
              "rejected",
              "suspended",
              "additional_information_required",
            ].includes(body.status) &&
            !body.note?.trim()
          )
            return json({ error: "Add a reason for the seller." }, 422);
          application.status = body.status;
          application.review_message = String(body.note || "").slice(0, 2000);
          application.updated_at = new Date().toISOString();
          application.version++;
        } else if (body.action === "settings") {
          settings = settings.map((s) =>
            s.country === body.settings?.country
              ? { ...s, ...body.settings }
              : s,
          );
        }
        return json({ ok: true });
      }
      const country = url.searchParams.get("country"),
        status = url.searchParams.get("status"),
        served = url.searchParams.get("served"),
        q = (url.searchParams.get("q") || "").toLowerCase();
      const rows = [application].filter(
        (a) =>
          (!country || a.country === country) &&
          (!status || a.status === status) &&
          (!served ||
            (served === "both"
              ? ["CA", "US"].every((c) => a.details.shipsTo.includes(c))
              : a.details.shipsTo.includes(served))) &&
          a.details.businessName.toLowerCase().includes(q),
      );
      return json({
        applications: rows,
        total: rows.length,
        page: 1,
        settings,
        totals: { [application.status]: 1 },
      });
    }
    if (path === "/api/admin/marketplace-waitlist")
      return json({
        records: [],
        total: 0,
        page: 1,
        totals: { all: 0, buyer: 0, seller: 0 },
      });
    if (path === "/api/admin/marketplace-waitlist/export") {
      res.setHeader("Content-Type", "text/csv");
      return res.end("email,country,status\n");
    }
    if (path === "/api/admin/marketplace-waitlist/session")
      return json({ ok: true });
    if (path.startsWith("/api/"))
      return json(
        { error: "This endpoint is not part of the local demo." },
        404,
      );
    res.setHeader("Content-Type", "text/html");
    res.end(html);
  } catch {
    json(
      {
        error:
          "Unable to complete this demo action. Check the input and try again.",
      },
      422,
    );
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    `Local-only demo ready: ${origin}. No Supabase connection or credentials loaded.`,
  ),
);
