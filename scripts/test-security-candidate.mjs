import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import assert from "node:assert/strict";
const [cli, deployment] = process.argv.slice(2);
const folder = ".migration-private/security-rotation";
const env = parseEnv(await readFile(`${folder}/candidate.env`, "utf8"));
let cookie = "";
async function request(path, method = "GET", data, authenticated = false) {
  const args = [cli, "curl", path, "--deployment", deployment, "--", "--silent", "--show-error", "--request", method, "--header", `Origin: https://${deployment}`, "--header", "Content-Type: application/json", "--output", `${folder}/candidate-response.tmp`, "--dump-header", `${folder}/candidate-headers.tmp`, "--write-out", "%{http_code}"];
  // Keep passwords and session cookies out of command arguments and logs.
  if (authenticated) {
    await writeFile(`${folder}/candidate-cookie.tmp`, `Cookie: ${cookie}\n`, { mode: 0o600 });
    args.push("--header", `@${folder}/candidate-cookie.tmp`);
  }
  if (data !== undefined) {
    await writeFile(`${folder}/candidate-request.tmp`, JSON.stringify(data), { mode: 0o600 });
    args.push("--data-binary", `@${folder}/candidate-request.tmp`);
  }
  const output = execFileSync(process.execPath, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
  const status = Number(output.trim().slice(-3));
  const headers = await readFile(`${folder}/candidate-headers.tmp`, "utf8");
  const text = await readFile(`${folder}/candidate-response.tmp`, "utf8");
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status, headers, body };
}
try {
  assert.match(deployment, /^melonwebsite-[a-z0-9-]+\.vercel\.app$/);
  const home = await request("/");
  assert.equal(home.status, 200);
  assert.match(home.headers, /x-frame-options: DENY/i);
  const challenge = await request("/api/marketplace-waitlist");
  assert.equal(challenge.status, 200);
  assert.ok(challenge.body.challenge.startsWith("v2:"));
  assert.equal((await request("/api/admin/marketplace-waitlist")).status, 401);
  const previous = (await readFile(".env.waitlist-admin-password.local", "utf8")).trim();
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "POST", { email: env.WAITLIST_ADMIN_EMAIL, password: previous })).status, 401);
  const password = (await readFile(`${folder}/admin-password.txt`, "utf8")).trim();
  const login = await request("/api/admin/marketplace-waitlist/session", "POST", { email: env.WAITLIST_ADMIN_EMAIL, password });
  assert.equal(login.status, 200);
  cookie = login.headers.match(/set-cookie:\s*(__Host-melon-waitlist-admin=[^;\r\n]+)/i)?.[1];
  assert.ok(cookie);
  assert.equal((await request("/api/admin/marketplace-waitlist", "GET", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist/export", "GET", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true)).status, 200);
  assert.equal((await request("/api/admin/marketplace-waitlist", "GET", undefined, true)).status, 401);
  cookie = "";
  for (const path of ["/seller/register", "/api/seller/auth", "/api/checkout", "/api/demo/reset"]) assert.equal((await request(path)).status, 404);
  console.log("PASS: protected security-only candidate, new admin login/CSV/logout, old-password rejection, v2 challenges, security headers; seller/demo/checkout endpoints absent.");
} catch {
  console.error("Candidate verification failed; responses retained in the private rotation folder, not printed.");
  process.exitCode = 1;
} finally {
  if (cookie) await request("/api/admin/marketplace-waitlist/session", "DELETE", undefined, true).catch(() => {});
}
