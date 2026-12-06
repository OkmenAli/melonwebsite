import { loadEnvFile } from "node:process";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { passwordMatches } from "../lib/waitlist/core.ts";
const base = "https://www.themelon.app";
loadEnvFile(process.argv[2]);
const password = (await readFile(process.argv[3] || ".env.waitlist-admin-password.local", "utf8")).trim();
assert.ok(passwordMatches(password, process.env.WAITLIST_ADMIN_PASSWORD_HASH));
const stamp = Date.now();
const email = `melon-cutover-test-${stamp}@example.com`;
const concurrentEmail = `melon-cutover-concurrency-${stamp}@example.com`;
const unsubscribe = [];
let cookie = "";
async function request(path, method = "GET", body, auth = false, origin = base) {
  const response = await fetch(base + path, { method, redirect: "manual", signal: AbortSignal.timeout(30000),
    headers: { Origin: origin, "Content-Type": "application/json", ...(auth ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = await response.text();
  let data; try { data = JSON.parse(raw); } catch { data = raw; }
  return { status: response.status, headers: response.headers, data };
}
async function challenge() {
  const r = await request("/api/marketplace-waitlist");
  assert.equal(r.status, 200);
  return r.data.challenge;
}
async function signup(input) {
  const token = await challenge();
  await new Promise((resolve) => setTimeout(resolve, 2200));
  const result = await request("/api/marketplace-waitlist", "POST", { ...input, challenge: token });
  if (result.status === 201) unsubscribe.push(result.data.unsubscribeToken);
  return result;
}
try {
  for (const path of ["/", "/marketplace", "/our-mission", "/insights"]) assert.equal((await request(path)).status, 200);
  for (const path of ["/api/admin/marketplace-waitlist", "/api/admin/marketplace-waitlist/export"]) assert.equal((await request(path)).status, 401);
  assert.equal((await request("/api/marketplace-waitlist", "POST", {})).status, 422);
  assert.equal((await request("/api/marketplace-waitlist", "POST", {}, false, "https://example.com")).status, 403);
  const buyer = { role: "buyer", email, country: "Canada", consent: true, website: "" };
  assert.equal((await signup(buyer)).status, 201);
  assert.equal((await signup(buyer)).status, 409);
  assert.equal((await signup({ ...buyer, role: "seller", businessName: "CUTOVER TEST - DO NOT CONTACT", category: "farms", businessLink: "" })).status, 201);
  const challenges = [await challenge(), await challenge()];
  await new Promise((resolve) => setTimeout(resolve, 2200));
  const concurrent = await Promise.all(challenges.map((token) => request("/api/marketplace-waitlist", "POST", { ...buyer, email: concurrentEmail, challenge: token })));
  for (const result of concurrent) if (result.status === 201) unsubscribe.push(result.data.unsubscribeToken);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await signup({ ...buyer, email: `melon-rate-test-${stamp}@example.com` })).status, 429);
  console.log("PASS: live buyer/seller persistence, duplicates, concurrent create protection, validation, origin protection and rate limiting.");
  for (const token of unsubscribe) assert.equal((await request("/api/marketplace-waitlist/unsubscribe", "POST", { token })).status, 200);
  const login = await request("/api/admin/marketplace-waitlist/session", "POST", { email: process.env.WAITLIST_ADMIN_EMAIL, password });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i); assert.match(setCookie, /Secure/i); assert.match(setCookie, /SameSite=strict/i);
  cookie = setCookie.split(";")[0];
  const query = `q=${encodeURIComponent(String(stamp))}&status=unsubscribed`;
  const listed = await request(`/api/admin/marketplace-waitlist?${query}`, "GET", undefined, true);
  assert.equal(listed.status, 200); assert.equal(listed.data.total, 3);
  const sellers = await request(`/api/admin/marketplace-waitlist?${query}&role=seller`, "GET", undefined, true);
  assert.equal(sellers.data.total, 1);
  const exported = await request(`/api/admin/marketplace-waitlist/export?${query}`, "GET", undefined, true);
  assert.equal(exported.status, 200); assert.match(exported.headers.get("content-type"), /text\/csv/);
  assert.ok(exported.data.includes(email) && exported.data.includes("consentAt") && exported.data.includes("unsubscribedAt"));
  assert.equal((await request("/admin/marketplace-waitlist", "GET", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist", "GET", undefined, true)).status, 401);
  cookie = "";
  await writeFile(`.migration-private/cutover-live-${stamp}.json`, JSON.stringify({ stamp, emails: [email, concurrentEmail], testRegistrations: 3, allUnsubscribed: true }), { flag: "wx", mode: 0o600 });
  console.log("PASS: live unsubscribe, existing admin login/dashboard, role filters, consent-aware CSV, secure session and logout.");
  console.log("Three clearly labeled, unsubscribed test registrations retained for audit. No original registration changed; no emails sent.");
} catch {
  console.error("Live cutover checks failed; inspect service status. No credentials or customer records logged.");
  process.exitCode = 1;
} finally {
  for (const token of unsubscribe) await request("/api/marketplace-waitlist/unsubscribe", "POST", { token }).catch(() => {});
  if (cookie) await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true).catch(() => {});
}
