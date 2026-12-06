import assert from "node:assert/strict";
import { readFile, writeFile, copyFile, constants } from "node:fs/promises";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const base = "https://melonwebsite-laq0wibk5-okmenalis-projects.vercel.app";
const folder = ".migration-private/marketplace-release-testing";
const action = process.argv[2];
let stage = "configuration";
try {
  assert.ok(["correct-address", "add-second", "prepare-reset", "verify-reset", "reset-roundtrip", "register", "status", "login"].includes(action));
  const env = parseEnv(await readFile(".env.migration.local", "utf8"));
  assert.equal(new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, "numdnllmjjklhmuajynq.supabase.co");
  const admin = createClient(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL, env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  if (action === "correct-address") {
    stage = "retire-mistaken-test-accounts";
    const old = JSON.parse(await readFile(`${folder}/auth-accounts.json`, "utf8"));
    if (old.length === 1 && old[0].email === "support+marketplace@themelon.app") {
      console.log("Correct test address is already configured.");
      process.exit(0);
    }
    assert.deepEqual(old.map(a => a.email), ["support+marketplace-test-a@melon.app", "support+marketplace-test-b@melon.app"]);
    try { await copyFile(`${folder}/auth-accounts.json`, `${folder}/retired-wrong-domain-accounts.json`, constants.COPYFILE_EXCL); }
    catch (error) { if (error.code !== "EEXIST") throw error; }
    for (const account of old) {
      assert.ok(account.registered && account.id);
      const found = await admin.auth.admin.getUserById(account.id);
      assert.equal(found.error, null);
      assert.equal(found.data.user.email, account.email);
      assert.equal(found.data.user.user_metadata.full_name, `Marketplace release test ${account.label.toUpperCase()}`);
      const changed = await admin.auth.admin.updateUserById(account.id, { ban_duration: "87600h" });
      assert.equal(changed.error, null);
      const checked = await admin.auth.admin.getUserById(account.id);
      assert.equal(checked.error, null);
      assert.ok(new Date(checked.data.user.banned_until).getTime() > Date.now());
    }
    const replacement = [{ label: "a", email: "support+marketplace@themelon.app", password: randomBytes(24).toString("base64url") + "aA1!", cookies: {}, registered: false }];
    await writeFile(`${folder}/auth-accounts.json`, JSON.stringify(replacement), { mode: 0o600 });
    await writeFile(`${folder}/address-correction.json`, JSON.stringify({ verifiedAt: new Date().toISOString(), mistakenTestAccountsDisabled: 2, correctAddress: replacement[0].email, otherAccountsUnchanged: true }));
    console.log("PASS: both mistaken test accounts disabled, not deleted. Correct address configured; other accounts unchanged.");
    process.exit(0);
  }
  const bypass = (await readFile(`${folder}/bypass.txt`, "utf8")).trim();
  let accounts;
  try { accounts = JSON.parse(await readFile(`${folder}/auth-accounts.json`, "utf8")); }
  catch (error) {
    if (error.code !== "ENOENT" || action !== "register") throw error;
    accounts = [{ label: "a", email: "support+marketplace@themelon.app", password: randomBytes(24).toString("base64url") + "aA1!", cookies: {}, registered: false }];
    await writeFile(`${folder}/auth-accounts.json`, JSON.stringify(accounts), { flag: "wx", mode: 0o600 });
  }
  const allowedEmails = ["support+marketplace@themelon.app", "support+marketplace-test-b@themelon.app"];
  assert.deepEqual(accounts.map(a => a.email), allowedEmails.slice(0, accounts.length));
  assert.ok(accounts.length >= 1 && accounts.length <= 2);
  const save = () => writeFile(`${folder}/auth-accounts.json`, JSON.stringify(accounts), { mode: 0o600 });
  if (action === "add-second") {
    if (accounts.length === 1) {
      accounts.push({ label: "b", email: allowedEmails[1], password: randomBytes(24).toString("base64url") + "aA1!", cookies: {}, registered: false });
      await save();
    }
    console.log("Second approved test address prepared. No email sent yet.");
    process.exit(0);
  }
  if (action === "prepare-reset") {
    const account = accounts[0];
    account.pendingResetPassword ||= randomBytes(24).toString("base64url") + "aA1!";
    await save();
    await writeFile(`${folder}/test-reset-password.txt`, account.pendingResetPassword, { mode: 0o600 });
    console.log("Test reset password saved privately; current password unchanged.");
    process.exit(0);
  }
  const request = async (account, path, method = "GET", body) => {
    const r = await fetch(base + path, { method, redirect: "manual", signal: AbortSignal.timeout(30000), headers: { "x-vercel-protection-bypass": bypass, Origin: base, "Content-Type": "application/json", Cookie: Object.entries(account.cookies).map(([k,v]) => `${k}=${v}`).join("; ") }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) {
      const pair = c.split(";")[0], split = pair.indexOf("=");
      const key = pair.slice(0, split), value = pair.slice(split + 1);
      if (!value || /max-age=0(?:;|$)/i.test(c)) delete account.cookies[key]; else account.cookies[key] = value;
    }
    let data; try { data = await r.json(); } catch { data = null; }
    return { status: r.status, data };
  };
  const find = async email => {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    assert.equal(error, null);
    return data.users.find(u => u.email === email);
  };
  for (const account of accounts) {
    if (process.argv[3] && account.label !== process.argv[3]) continue;
    stage = `${action}-${account.label}`;
    let user = await find(account.email);
    if (action === "register") {
      if (!account.registered && !user) {
        const response = await request(account, "/api/seller/auth", "POST", { action: "register", email: account.email, name: `Marketplace release test ${account.label.toUpperCase()}`, password: account.password, confirm: account.password, website: "" });
        await save();
        assert.equal(response.status, 200);
        user = await find(account.email);
        assert.ok(user && !user.email_confirmed_at);
        account.id = user.id; account.registered = true; account.requestedAt = new Date().toISOString();
        await save();
      } else assert.ok(account.registered && user?.id === account.id);
      if (!user.email_confirmed_at) {
        assert.equal((await request(account, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.password, website: "" })).status, 401);
        assert.equal((await request(account, "/api/seller/application")).status, 401);
        account.unverifiedLoginRejected = true; await save();
      }
      console.log(`Test ${account.label.toUpperCase()}: registration saved; verification email requested; confirmed=${Boolean(user.email_confirmed_at)}. Inbox delivery still needs confirmation.`);
    } else {
      assert.ok(user && user.id === account.id);
      account.emailVerified = Boolean(user.email_confirmed_at);
      if (action === "reset-roundtrip") {
        assert.equal(account.label, "b");
        stage = "roundtrip-initial-login";
        assert.equal((await request(account, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.password, website: "" })).status, 200);
        const next = randomBytes(24).toString("base64url") + "aA1!";
        account.pendingResetPassword = next;
        await save();
        stage = "roundtrip-save-password";
        assert.equal((await request(account, "/api/seller/auth", "POST", { action: "reset", password: next, confirm: next, currentPassword: account.password, accountId: account.id, website: "" })).status, 200);
        stage = "roundtrip-new-password-login";
        const fresh = { cookies: {} };
        assert.equal((await request(fresh, "/api/seller/auth", "POST", { action: "login", email: account.email, password: next, website: "" })).status, 200);
        stage = "roundtrip-old-password-rejection";
        assert.equal((await request({ cookies: {} }, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.password, website: "" })).status, 401);
        account.password = next;
        delete account.pendingResetPassword;
        account.cookies = fresh.cookies;
        account.resetRoundtripPassed = true;
        await save();
        console.log("PASS: second account password saved through website, new login accepted, old password rejected.");
      }
      if (action === "verify-reset") {
        assert.equal(account.label, "a");
        assert.ok(account.pendingResetPassword && account.pendingResetPassword !== account.password);
        const fresh = { cookies: {} };
        stage = "reset-old-password-rejection";
        assert.equal((await request(fresh, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.password, website: "" })).status, 401);
        stage = "reset-new-password-login";
        assert.equal((await request(fresh, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.pendingResetPassword, website: "" })).status, 200);
        stage = "reset-protected-access";
        assert.equal((await request(fresh, "/api/seller/application")).status, 200);
        account.password = account.pendingResetPassword;
        delete account.pendingResetPassword;
        account.cookies = fresh.cookies;
        account.resetVerifiedAt = new Date().toISOString();
        await save();
        assert.equal((await request(account, "/api/seller/auth", "POST", { action: "logout" })).status, 200);
        assert.equal((await request(account, "/api/seller/application")).status, 401);
        await save();
        console.log("PASS: old password rejected, new password accepted, protected access granted, logout removes access.");
      }
      if (action === "login" || action === "verify-reset") {
        assert.ok(account.emailVerified, "Email must be confirmed by its recipient first");
        assert.equal((await request(account, "/api/seller/auth", "POST", { action: "login", email: account.email, password: account.password, website: "" })).status, 200);
        assert.equal((await request(account, "/api/seller/application")).status, 200);
        account.loginPassed = true;
      }
      await save();
      console.log(`Test ${account.label.toUpperCase()}: emailVerified=${account.emailVerified}, loginPassed=${Boolean(account.loginPassed)}.`);
    }
  }
} catch (error) {
  console.error("Hosted authentication test stopped at", stage, "status", typeof error.actual === "number" ? error.actual : "not available", "; no credentials or session data displayed.");
  process.exitCode = 1;
}
