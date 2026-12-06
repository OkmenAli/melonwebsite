import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const [driver, mode = "inspect"] = process.argv.slice(2);
const backup = ".migration-private/phase4-final-precleanup-20261206-02";
const emails = ["support+marketplace@themelon.app", "support+marketplace-test-b@themelon.app", "support+marketplace-test-a@melon.app", "support+marketplace-test-b@melon.app"];
let db;
let stage = "configuration";
try {
  assert.ok(["inspect", "apply"].includes(mode));
  loadEnvFile(".env.migration.local");
  const ref = "numdnllmjjklhmuajynq";
  const api = new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL);
  const url = new URL(process.env.MARKETPLACE_DATABASE_URL);
  assert.equal(api.hostname, `${ref}.supabase.co`);
  assert.ok(url.hostname === `db.${ref}.supabase.co` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${ref}`));
  url.search = "";
  const manifest = JSON.parse(await readFile(`${backup}/manifest.json`, "utf8"));
  assert.equal(manifest.project, ref);
  assert.ok(manifest.restoreDrillCompleted && manifest.restoredTableHashesMatched);
  const cert = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
  assert.ok(cert.ok);
  const { default: pg } = await import(pathToFileURL(driver).href);
  db = new pg.Client({ connectionString: url.toString(), ssl: { ca: await cert.text(), rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await db.connect();
  const hashRows = async table => createHash("sha256").update(JSON.stringify((await db.query(`select to_jsonb(t) as row from public.${table} t order by to_jsonb(t)::text`)).rows.map(r => r.row))).digest("hex");
  const waitlistBefore = await hashRows("marketplace_waitlist_registrations");
  assert.equal(waitlistBefore, manifest.tableHashes["public.marketplace_waitlist_registrations"]);
  stage = "inventory";
  const users = (await db.query("select id,email from auth.users where email=any($1)", [emails])).rows;
  const ids = users.map(u => u.id);
  const applications = (await db.query("select id,details from public.marketplace_applications where user_id=any($1::uuid[])", [ids])).rows;
  for (const a of applications) assert.match(a.details.businessName, /^RELEASE TEST [AB] - NOT A REAL BUSINESS$/);
  const businesses = applications.map(a => a.id);
  const assets = (await db.query("select id,object_path from public.marketplace_catalog_assets where business_id=any($1::uuid[])", [businesses])).rows;
  for (const a of assets) assert.ok(manifest.files.some(f => f.bucket_id === "pending-uploads" && f.name === a.object_path && f.verifiedDecryption));
  const entries = (await db.query("select id from public.marketplace_catalog where business_id=any($1::uuid[])", [businesses])).rows.map(r => r.id);
  const plan = { users: users.length, applications: applications.length, catalogEntries: entries.length, assets: assets.length, backupVerified: true, waitlistUnchanged: true };
  console.log(JSON.stringify({ mode, ...plan }));
  if (mode === "apply") {
    stage = "transactional-test-record-cleanup";
    await db.query("begin");
    await db.query("delete from public.marketplace_catalog_activity where entry_id=any($1::uuid[])", [entries]);
    await db.query("delete from public.marketplace_catalog_events where business_id=any($1::uuid[])", [businesses]);
    await db.query("delete from public.marketplace_catalog where business_id=any($1::uuid[])", [businesses]);
    await db.query("delete from public.marketplace_catalog_assets where business_id=any($1::uuid[])", [businesses]);
    await db.query("delete from public.marketplace_product_markets where product_id in (select id from public.marketplace_products where business_id=any($1::uuid[]))", [businesses]);
    for (const table of ["marketplace_products", "marketplace_storefronts", "marketplace_memberships"])
      await db.query(`delete from public.${table} where business_id=any($1::uuid[])`, [businesses]);
    await db.query("delete from public.marketplace_businesses where owner_id=any($1::uuid[])", [ids]);
    await db.query("delete from public.marketplace_admin_events where application_id=any($1::uuid[])", [businesses]);
    await db.query("delete from public.marketplace_applications where user_id=any($1::uuid[])", [ids]);
    await db.query("delete from public.marketplace_profiles where user_id=any($1::uuid[])", [ids]);
    assert.equal(await hashRows("marketplace_waitlist_registrations"), waitlistBefore);
    // Retain exact identifiers privately so a partial external cleanup is recoverable.
    await writeFile(`${backup}/cleanup-plan.private.json`, JSON.stringify({ ids, assets, entries, businesses }), { flag: "wx" });
    await db.query("commit");
    const client = createClient(api.origin, process.env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    stage = "test-asset-cleanup";
    if (assets.length) {
      const result = await client.storage.from("pending-uploads").remove(assets.map(a => a.object_path));
      assert.equal(result.error, null);
    }
    stage = "test-account-cleanup";
    for (const id of ids) assert.equal((await client.auth.admin.deleteUser(id)).error, null);
    assert.equal(Number((await db.query("select count(*) n from auth.users where id=any($1::uuid[])", [ids])).rows[0].n), 0);
    assert.equal(Number((await db.query("select count(*) n from storage.objects where bucket_id='pending-uploads' and name=any($1::text[])", [assets.map(a => a.object_path)])).rows[0].n), 0);
    assert.equal(await hashRows("marketplace_waitlist_registrations"), waitlistBefore);
    await writeFile(`${backup}/cleanup-result.json`, JSON.stringify({ ...plan, completedAt: new Date().toISOString() }));
    console.log("PASS: known test accounts, catalog records and assets removed; waitlist checksum unchanged.");
  }
} catch {
  if (db) await db.query("rollback").catch(() => {});
  console.error(`Cleanup stopped at ${stage}; inspect private backup evidence before retrying.`);
  process.exitCode = 1;
} finally { if (db) await db.end(); }
