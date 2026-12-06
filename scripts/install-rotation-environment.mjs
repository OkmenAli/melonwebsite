import { readFile, writeFile, access } from "node:fs/promises";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
const cli = process.argv[2];
const team = "team_mc57mNt1iJhF1gJAmW5ir8bp", project = "prj_YPtviIHH8gP1jhks4NuNNtqSC2WT";
const api = (path, args = [], input) => JSON.parse(execFileSync(process.execPath, [cli, "api", path, "--raw", ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }));
try {
  if (process.argv[3] !== "approved-security-only") throw new Error();
  const path = ".migration-private/security-rotation/candidate.env";
  const env = parseEnv(await readFile(path, "utf8"));
  if (env.WAITLIST_SECRET_VERSION !== "v2" || env.MARKETPLACE_SELLER_ENABLED !== "false") throw new Error();
  // Retain the legacy variable name for operator compatibility, but never its compromised value.
  env.WAITLIST_DATA_SECRET ||= randomBytes(32).toString("hex");
  await writeFile(path, Object.entries(env).map(([k,v])=>`${k}=${JSON.stringify(v)}`).join("\n")+"\n", { mode: 0o600 });
  const names = ["WAITLIST_ADMIN_PASSWORD_HASH", "WAITLIST_DATA_SECRET", "WAITLIST_CHALLENGE_SECRET", "WAITLIST_UNSUBSCRIBE_SECRET", "WAITLIST_RATE_SECRET", "WAITLIST_SECRET_VERSION", "WAITLIST_STORAGE", "WAITLIST_MAINTENANCE", "MARKETPLACE_SELLER_ENABLED", "BLOB_READ_WRITE_TOKEN"];
  const before = api(`/v9/projects/${project}?teamId=${team}`);
  const protectionFile = ".migration-private/security-rotation/protection-before.json";
  try { await access(protectionFile); } catch { await writeFile(protectionFile, JSON.stringify({ protectionBypass: before.protectionBypass ?? {} }), { flag: "wx", mode: 0o600 }); }
  const inputFile = ".migration-private/security-rotation/environment-payload.json";
  await writeFile(inputFile, JSON.stringify(names.map(key => ({ key, value: env[key], type: "sensitive", target: ["production"] }))), { mode: 0o600 });
  const auth = JSON.parse(await readFile(`${process.env.APPDATA}/com.vercel.cli/Data/auth.json`, "utf8"));
  const response = await fetch(`https://api.vercel.com/v10/projects/${project}/env?teamId=${team}&upsert=true`, {
    method: "POST", headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
    body: await readFile(inputFile, "utf8"), signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  if (!response.ok) {
    console.error("Provider response:", response.status, /^[a-zA-Z0-9_-]+$/.test(result.error?.code ?? "") ? result.error.code : "REJECTED");
    throw new Error();
  }
  if (result.error || result.failed?.length) throw new Error();
  let listed = api(`/v9/projects/${project}/env?teamId=${team}`).envs;
  // Blob regeneration may recreate a separate Preview/Development credential binding.
  for (const entry of listed.filter(e => names.includes(e.key) && !e.target.includes("production"))) {
    const removed = await fetch(`https://api.vercel.com/v9/projects/${project}/env/${entry.id}?teamId=${team}`, { method: "DELETE", headers: { Authorization: `Bearer ${auth.token}` } });
    if (!removed.ok) throw new Error();
  }
  listed = api(`/v9/projects/${project}/env?teamId=${team}`).envs;
  for (const name of names) {
    const matches = listed.filter(e => e.key === name);
    if (matches.length !== 1 || matches[0].type !== "sensitive" || matches[0].target.length !== 1 || matches[0].target[0] !== "production") throw new Error();
  }
  console.log("PASS: replacement keys installed as production-only Secrets; seller features disabled. Existing live deployment remains unchanged until promotion.");
} catch (error) {
  const privateValues = Object.values(parseEnv(await readFile(".migration-private/security-rotation/candidate.env", "utf8"))).filter(v => v.length > 6);
  let diagnostic = String(error.stderr || "");
  for (const value of privateValues) diagnostic = diagnostic.replaceAll(value, "[REDACTED]");
  diagnostic = diagnostic.replace(/(?:sb_secret_|vercel_blob_rw_)[A-Za-z0-9_-]+/g, "[REDACTED]");
  console.error(diagnostic.slice(-1200));
  let code = "VERIFICATION_FAILED";
  try { const candidate = JSON.parse(error.stdout?.toString() || "{}").error?.code; if (/^[a-zA-Z0-9_-]+$/.test(candidate ?? "")) code = candidate; } catch {}
  console.error("Environment installation stopped safely:", code, "; do not promote until metadata is verified. No credentials printed."); process.exitCode = 1;
}
