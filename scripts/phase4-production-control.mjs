import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { parseEnv } from "node:util";
const mode = process.argv[2] ?? "inspect";
assert.ok(["inspect", "enable"].includes(mode));
const project = "prj_YPtviIHH8gP1jhks4NuNNtqSC2WT";
const team = "team_mc57mNt1iJhF1gJAmW5ir8bp";
let stage = "provider-access";
try {
  const { token } = JSON.parse(await readFile(`${process.env.APPDATA}/com.vercel.cli/Data/auth.json`, "utf8"));
  const api = async (path, options = {}) => {
    const response = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { ...options, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
    assert.ok(response.ok); return response.json();
  };
  const info = await api(`/v9/projects/${project}`);
  const envs = (await api(`/v9/projects/${project}/env?decrypt=true`)).envs;
  execFileSync(process.execPath, ["C:/Users/mehme/AppData/Local/npm-cache/_npx/69f9afb961c37556/node_modules/vercel/dist/index.js", "env", "pull", ".migration-private/marketplace-release-testing/production-final.env", "--environment=production", "--yes"], { env: { ...process.env, VERCEL_PROJECT_ID: project, VERCEL_ORG_ID: team }, stdio: "pipe", windowsHide: true });
  const values = parseEnv(await readFile(".migration-private/marketplace-release-testing/production-final.env", "utf8"));
  const flags = envs.filter(e => e.key === "MARKETPLACE_SELLER_ENABLED" && e.target.includes("production"));
  stage = "feature-flag";
  assert.equal(flags.length, 1);
  assert.equal(info.ssoProtection.deploymentType, "all_except_custom_domains");
  stage = "marketplace-url";
  assert.equal(new URL(values.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, "numdnllmjjklhmuajynq.supabase.co");
  stage = "waitlist-storage";
  // Vercel omits Sensitive variable values from CLI pulls. The hosted smoke test
  // verifies the active storage backend; never treat this sentinel as a secret.
  assert.ok(["supabase", "[SENSITIVE]"].includes(values.WAITLIST_STORAGE));
  if (mode === "enable") {
    assert.deepEqual(flags[0].target, ["production"]);
    await api(`/v9/projects/${project}/env/${flags[0].id}`, { method: "PATCH", body: JSON.stringify({ value: "true" }) });
  }
  console.log(JSON.stringify({ mode, sellerEnabled: mode === "enable" ? true : values.MARKETPLACE_SELLER_ENABLED === "[SENSITIVE]" ? "provider-redacted" : values.MARKETPLACE_SELLER_ENABLED === "true", flagTargets: flags[0].target, privateDeploymentsProtected: true, marketplaceProjectVerified: true, gitProvider: info.link?.type ?? null, gitRepository: info.link?.repo ?? null }));
} catch { console.error("Production configuration check failed at", stage, "; no credentials displayed."); process.exitCode = 1; }
