import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
const base = "https://www.themelon.app";
let cookie = "", stage = "public-pages";
async function request(path, method = "GET", data, origin = base) {
  return fetch(base + path, { method, redirect: "manual", signal: AbortSignal.timeout(30000), headers: { Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) });
}
try {
  for (const path of ["/", "/marketplace", "/sell", "/seller/register", "/seller/login", "/seller/forgot-password", "/support", "/insights"]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  }
  stage = "authorization";
  for (const path of ["/api/seller/application", "/api/seller/catalog", "/api/admin/marketplace", "/api/admin/catalog"]) assert.equal((await request(path)).status, 401);
  for (const path of ["/api/checkout", "/api/demo/reset", "/api/stripe"]) assert.equal((await request(path)).status, 404);
  assert.equal((await request("/api/seller/auth", "POST", {}, "https://example.invalid")).status, 403);
  stage = "admin-access";
  const env = parseEnv(await readFile(".env.migration.local", "utf8"));
  const password = (await readFile(".env.waitlist-admin-password.local", "utf8")).trim();
  const login = await request("/api/admin/marketplace-waitlist/session", "POST", { email: env.WAITLIST_ADMIN_EMAIL, password });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  assert.ok(cookie.includes("__Host-melon-waitlist-admin="));
  for (const path of ["/api/admin/marketplace-waitlist", "/api/admin/marketplace-waitlist/export", "/api/admin/catalog"]) assert.equal((await request(path)).status, 200);
  const response = await request("/api/admin/marketplace");
  assert.equal(response.status, 200);
  const admin = await response.json();
  assert.ok(admin.settings.every(s => s.launch_at === null && !s.pricing_approved));
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "DELETE")).status, 200);
  assert.equal((await request("/api/admin/marketplace")).status, 401);
  cookie = "";
  console.log("PASS: live pages, registration/login/recovery routes, security headers, admin access/export/logout, authorization, CSRF and disabled commerce/demo/countdown.");
} catch (error) {
  console.error("Production verification failed at", stage, "status", typeof error.actual === "number" ? error.actual : "not available"); process.exitCode = 1;
} finally { if (cookie) await request("/api/admin/marketplace-waitlist/session", "DELETE").catch(() => {}); }
