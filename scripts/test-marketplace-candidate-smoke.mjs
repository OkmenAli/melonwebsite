import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, access, rename } from "node:fs/promises";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const base = process.env.MARKETPLACE_TEST_BASE || "https://melonwebsite-lm2s3hewk-okmenalis-projects.vercel.app";
assert.match(base, /^https:\/\/melonwebsite-[a-z0-9]+-okmenalis-projects\.vercel\.app$/);
const folder = ".migration-private/marketplace-release-testing";
const project = "prj_YPtviIHH8gP1jhks4NuNNtqSC2WT", team = "team_mc57mNt1iJhF1gJAmW5ir8bp";
let cookie = "", bypass = "", stage = "provider-access";
async function request(path, method = "GET", data, origin = base) {
  const response = await fetch(base + path, { method, redirect: "manual", signal: AbortSignal.timeout(30000), headers: { "x-vercel-protection-bypass": bypass, Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) });
  const raw = await response.text();
  let body; try { body = JSON.parse(raw); } catch { body = raw; }
  return { response, body };
}
try {
  await mkdir(folder, { recursive: true });
  const account = execFileSync("whoami.exe", { encoding: "utf8", windowsHide: true }).trim();
  execFileSync("icacls.exe", [resolve(folder), "/inheritance:r", "/grant:r", `${account}:(OI)(CI)F`], { stdio: "pipe", windowsHide: true });
  const auth = JSON.parse(await readFile(`${process.env.APPDATA}/com.vercel.cli/Data/auth.json`, "utf8"));
  const api = async (path, options = {}) => {
    const r = await fetch(`https://api.vercel.com${path}?teamId=${team}`, { ...options, headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000) });
    assert.ok(r.ok); return r.json();
  };
  const info = await api(`/v9/projects/${project}`);
  stage = "deployment-protection";
  assert.equal(info.ssoProtection.deploymentType, "all_except_custom_domains");
  if (process.argv.includes("--revoke")) {
    const secret = (await readFile(`${folder}/bypass.txt`, "utf8")).trim();
    if (Object.hasOwn(info.protectionBypass ?? {}, secret)) await api(`/v1/projects/${project}/protection-bypass`, { method: "PATCH", body: JSON.stringify({ revoke: { secret, regenerate: false } }) });
    const after = await api(`/v9/projects/${project}`);
    assert.ok(!Object.hasOwn(after.protectionBypass ?? {}, secret));
    await rename(`${folder}/bypass.txt`, `${folder}/retired-bypass-${Date.now()}.txt`);
    console.log("PASS: this test run's temporary deployment bypass was revoked; other protection settings unchanged.");
    process.exit(0);
  }
  try { await access(`${folder}/protection-before.json`); } catch { await writeFile(`${folder}/protection-before.json`, JSON.stringify({ protectionBypass: info.protectionBypass ?? {} }), { flag: "wx" }); }
  try { bypass = (await readFile(`${folder}/bypass.txt`, "utf8")).trim(); }
  catch {
    const result = await api(`/v1/projects/${project}/protection-bypass`, { method: "PATCH", body: JSON.stringify({ generate: { note: "Temporary marketplace release tests" } }) });
    const added = Object.keys(result.protectionBypass ?? {}).filter(k => !Object.hasOwn(info.protectionBypass ?? {}, k));
    assert.equal(added.length, 1); bypass = added[0];
    await writeFile(`${folder}/bypass.txt`, bypass, { flag: "wx" });
  }
  stage = "protected-route";
  assert.ok([401, 302, 307].includes((await fetch(base + "/seller/register", { redirect: "manual" })).status));
  stage = "live-domain";
  assert.equal((await fetch("https://www.themelon.app/seller/register", { redirect: "manual" })).status, 200);
  for (const path of ["/", "/marketplace", "/seller/register", "/seller/login", "/seller/forgot-password"]) { stage = path; assert.equal((await request(path)).response.status, 200); }
  const page = await request("/seller/login");
  const policy = page.response.headers.get("content-security-policy") ?? "";
  assert.match(policy, /script-src[^;]*'nonce-/);
  assert.match(policy, /'strict-dynamic'/);
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(policy));
  assert.ok(!policy.includes("'unsafe-eval'"));
  for (const path of ["/api/seller/application", "/api/seller/catalog", "/api/admin/marketplace", "/api/admin/catalog"]) assert.equal((await request(path)).response.status, 401);
  for (const path of ["/api/checkout", "/api/demo/reset", "/api/stripe"]) assert.equal((await request(path)).response.status, 404);
  assert.equal((await request("/api/seller/auth", "POST", {}, "https://example.invalid")).response.status, 403);
  const env = parseEnv(await readFile(".env.migration.local", "utf8"));
  stage = "admin-login";
  const password = (await readFile(".env.waitlist-admin-password.local", "utf8")).trim();
  const login = await request("/api/admin/marketplace-waitlist/session", "POST", { email: env.WAITLIST_ADMIN_EMAIL, password });
  assert.equal(login.response.status, 200);
  cookie = login.response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  assert.ok(cookie.includes("__Host-melon-waitlist-admin="));
  for (const path of ["/api/admin/marketplace-waitlist", "/api/admin/marketplace-waitlist/export", "/api/admin/marketplace", "/api/admin/catalog"]) { stage = path; assert.equal((await request(path)).response.status, 200); }
  assert.equal((await request("/api/admin/security")).response.status, 404);
  const settings = (await request("/api/admin/marketplace")).body.settings;
  assert.ok(settings.every(s => s.launch_at === null && s.pricing_approved === false));
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "DELETE")).response.status, 200);
  assert.equal((await request("/api/admin/marketplace")).response.status, 401);
  cookie = "";
  await writeFile(`${folder}/smoke.json`, JSON.stringify({ verifiedAt: new Date().toISOString(), base, protectedDeployment: true, liveUnchanged: true, adminLoginAndExport: true, anonymousDenied: true, countdownDisabled: true, commerceAndDemoAbsent: true }));
  console.log("PASS: protected candidate pages, CSP, server authorization, existing password-only admin login/export/logout, removed MFA endpoint, origin checks, disabled commerce/demo/countdown. Live domain unchanged.");
} catch (error) {
  console.error("Protected candidate smoke test failed at", stage, "status", typeof error.actual === "number" ? error.actual : "not available", "; no secrets or response data displayed."); process.exitCode = 1;
} finally { if (cookie) await request("/api/admin/marketplace-waitlist/session", "DELETE").catch(() => {}); }
