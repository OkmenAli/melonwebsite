import assert from "node:assert/strict";
import { readFile, writeFile, copyFile, constants } from "node:fs/promises";
import { parseEnv } from "node:util";

try {
  const root = ".migration-private/security-rotation";
  const evidence = JSON.parse(await readFile(`${root}/live-revocation.json`, "utf8"));
  assert.ok(evidence.oldPasswordRejected && evidence.oldSessionRejected && evidence.oldWaitlistSignatureRejected && evidence.v2Active);
  const auth = JSON.parse(await readFile(`${process.env.APPDATA}/com.vercel.cli/Data/auth.json`, "utf8"));
  const project = "prj_YPtviIHH8gP1jhks4NuNNtqSC2WT";
  const query = "?teamId=team_mc57mNt1iJhF1gJAmW5ir8bp";
  const api = async (path, options = {}) => {
    const response = await fetch(`https://api.vercel.com${path}${query}`, {
      ...options, headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000),
    });
    assert.ok(response.ok);
    return response.json();
  };
  const before = JSON.parse(await readFile(`${root}/protection-before.json`, "utf8")).protectionBypass;
  const current = await api(`/v9/projects/${project}`);
  assert.equal(current.ssoProtection?.deploymentType, "all_except_custom_domains");
  const additions = Object.keys(current.protectionBypass ?? {}).filter(key => !Object.hasOwn(before, key));
  for (const secret of additions) {
    await api(`/v1/projects/${project}/protection-bypass`, { method: "PATCH", body: JSON.stringify({ revoke: { secret, regenerate: false } }) });
  }
  const after = await api(`/v9/projects/${project}`);
  assert.deepEqual(Object.keys(after.protectionBypass ?? {}).sort(), Object.keys(before).sort());
  for (const host of ["melonwebsite-dvq3e2gd7-okmenalis-projects.vercel.app", "melonwebsite-kbuiaf5mn-okmenalis-projects.vercel.app"]) {
    const response = await fetch(`https://${host}/api/marketplace/admin/session`, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    assert.ok([401, 302, 307].includes(response.status));
  }
  const candidate = parseEnv(await readFile(`${root}/candidate.env`, "utf8"));
  const localPath = ".env.migration.local";
  const original = parseEnv(await readFile(localPath, "utf8"));
  const names = ["WAITLIST_ADMIN_PASSWORD_HASH", "WAITLIST_DATA_SECRET", "WAITLIST_CHALLENGE_SECRET", "WAITLIST_UNSUBSCRIBE_SECRET", "WAITLIST_RATE_SECRET", "WAITLIST_SECRET_VERSION"];
  for (const name of names) assert.ok(candidate[name]);
  for (const [source, destination] of [[localPath, `${root}/retired-migration.env`], [".env.waitlist-admin-password.local", `${root}/retired-admin-password.txt`]]) {
    try { await copyFile(source, destination, constants.COPYFILE_EXCL); } catch (error) { if (error.code !== "EEXIST") throw error; }
  }
  const updated = { ...original };
  for (const name of names) updated[name] = candidate[name];
  await writeFile(localPath, Object.entries(updated).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { mode: 0o600 });
  const saved = parseEnv(await readFile(localPath, "utf8"));
  for (const [name, value] of Object.entries(original)) if (!names.includes(name)) assert.equal(saved[name], value);
  await copyFile(`${root}/admin-password.txt`, ".env.waitlist-admin-password.local");
  await writeFile(`${root}/finalization.json`, JSON.stringify({ verifiedAt: new Date().toISOString(), temporaryBypassesRevoked: additions.length, historicalDeploymentsProtected: true, localCredentialsSynchronized: true, unrelatedEnvironmentUnchanged: true }), { mode: 0o600 });
  console.log("PASS: temporary bypasses revoked, historical endpoints protected, local credentials synchronized, unrelated settings preserved.");
} catch {
  console.error("Security finalization stopped. No credentials or response bodies displayed; inspect the completed evidence before retrying.");
  process.exitCode = 1;
}
