import { loadEnvFile } from "node:process";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { passwordMatches } from "../lib/waitlist/core.ts";

loadEnvFile(process.argv[2]);
const password = (await readFile(process.argv[3] || ".env.waitlist-admin-password.local", "utf8")).trim();
assert.ok(passwordMatches(password, process.env.WAITLIST_ADMIN_PASSWORD_HASH), "Existing admin password must match before requests");
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  stdio: "ignore",
  env: { ...process.env, NODE_ENV: "production", VERCEL: "", WAITLIST_STORAGE: "supabase", WAITLIST_MAINTENANCE: "false" },
});
let cookie = "";
const base = `http://127.0.0.1:${port}`;
async function request(path, method = "GET", body, authenticated = false) {
  return fetch(base + path, {
    method, redirect: "manual", signal: AbortSignal.timeout(30000),
    headers: { Origin: "https://www.themelon.app", "Content-Type": "application/json", ...(authenticated ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
try {
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(base + "/marketplace")).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, "Local website start");
  for (const path of ["/api/admin/marketplace-waitlist", "/api/admin/marketplace-waitlist/export"]) assert.equal((await request(path)).status, 401);
  const login = await request("/api/admin/marketplace-waitlist/session", "POST", { email: process.env.WAITLIST_ADMIN_EMAIL, password });
  assert.equal(login.status, 200, "Existing admin login");
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=strict/i);
  cookie = setCookie.split(";")[0];
  const result = await request("/api/admin/marketplace-waitlist", "GET", undefined, true);
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.ok(data.total >= 1);
  for (const role of ["buyer", "seller"]) {
    const filtered = await request(`/api/admin/marketplace-waitlist?role=${role}`, "GET", undefined, true);
    assert.equal(filtered.status, 200);
    assert.ok((await filtered.json()).records.every((r) => r.role === role));
  }
  const exported = await request("/api/admin/marketplace-waitlist/export", "GET", undefined, true);
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-type"), /text\/csv/);
  const text = await exported.text();
  assert.ok(text.includes("consentAt") && text.includes("unsubscribedAt"));
  for (const row of data.records) assert.ok(text.includes(row.email));
  const page = await request("/admin/marketplace-waitlist", "GET", undefined, true);
  assert.equal(page.status, 200);
  assert.ok(!(await page.text()).includes("Private storage is temporarily unavailable"));
  console.log("PASS: existing admin password, secure session, local dashboard, role filters, authenticated CSV and anonymous denial against hosted Supabase.");
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist", "GET", undefined, true)).status, 401);
  cookie = "";
  console.log("PASS: logout invalidates the newly created session. No registration was changed.");
} catch {
  console.error("Local admin integration test failed; no credentials or records logged.");
  process.exitCode = 1;
} finally {
  if (cookie) await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true).catch(() => {});
  child.kill();
  if (child.exitCode === null) await new Promise((resolve) => child.once("exit", resolve));
}
