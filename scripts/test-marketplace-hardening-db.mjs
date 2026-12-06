import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { randomUUID, createHash } from "node:crypto";
import { loadEnvFile } from "node:process";
const [driver, mode = "local"] = process.argv.slice(2);
let db;
try {
  if (mode === "hosted") {
    loadEnvFile(".env.migration.local");
    const ref = "numdnllmjjklhmuajynq", url = new URL(process.env.MARKETPLACE_DATABASE_URL);
    assert.equal(new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, `${ref}.supabase.co`);
    assert.ok(url.hostname === `db.${ref}.supabase.co` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${ref}`));
    url.search = "";
    const { default: pg } = await import(pathToFileURL(driver).href);
    const cert = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
    assert.ok(cert.ok);
    db = new pg.Client({ connectionString: url.toString(), ssl: { ca: await cert.text(), rejectUnauthorized: true } });
    await db.connect();
  } else {
    const { PGlite } = await import(pathToFileURL(driver).href); db = new PGlite();
    await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;grant usage on schema auth,public to anon,authenticated,service_role;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create table storage.objects(bucket_id text,name text,metadata jsonb);grant select on auth.users to service_role;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
    for (const name of ["202612040003_marketplace_phase1", "202612040004_marketplace_catalog", "202612040005_marketplace_browsing", "202612050007_marketplace_verified_application", "202612060008_marketplace_coming_soon"]) await db.exec(await readFile(`supabase/migrations/${name}.sql`, "utf8"));
  }
  const fingerprint = async () => mode !== "hosted" ? "local" : createHash("sha256").update(JSON.stringify((await db.query("select to_jsonb(t) r from public.marketplace_waitlist_registrations t order by to_jsonb(t)::text")).rows)).digest("hex");
  const before = await fingerprint();
  await db.query("begin");
  if (!(await db.query("select to_regclass('public.marketplace_uploads') t")).rows[0].t) {
    const sql = (await readFile("supabase/migrations/202612060009_marketplace_hardening.sql", "utf8")).replace(/^begin;\s*$/m, "").replace(/^commit;\s*$/m, "");
    if (mode === "local") await db.exec(sql); else await db.query(sql);
  }
  const denied = async (sql, args = []) => {
    await db.query("savepoint deny"); let failed = false;
    try { await db.query(sql, args); } catch { failed = true; }
    await db.query("rollback to savepoint deny"); assert.ok(failed);
  };
  const user = randomUUID(), other = randomUUID();
  await db.query("insert into auth.users(id,email_confirmed_at) values($1,now()),($2,now())", [user, other]);
  await db.query("set local role service_role");
  const details = { businessName: "ROLLBACK HARDENING TEST", businessType: "Farm", representativeName: "Test", position: "Owner", email: "test@example.com", phone: "4165550100", country: "CA", address: "Test", city: "Toronto", region: "ON", postalCode: "M5V1A1", description: "Test", shipsTo: ["CA"] };
  const app = (await db.query("select * from public.marketplace_save_application($1,'Test',$2,1,false,'test')", [user, details])).rows[0];
  const logo = randomUUID();
  await db.query("select public.marketplace_upload_reserve($1,$2,'logo',4194304)", [user, logo]);
  await denied("select public.marketplace_upload_finalize($1,$2,1)", [other, logo]);
  const v = (await db.query("select public.marketplace_upload_finalize($1,$2,$3) v", [user, logo, app.version])).rows[0].v;
  assert.equal(v, app.version + 1);
  assert.equal((await db.query("select * from public.marketplace_upload_cleanup_claim($1,$2)", [user, logo])).rows.length, 0);
  for (let i = 0; i < 4; i++) await db.query("select public.marketplace_upload_reserve($1,$2,'logo',4194304)", [user, randomUUID()]);
  await denied("select public.marketplace_upload_reserve($1,$2,'logo',1)", [user, randomUUID()]);
  const clean = (await db.query("update public.marketplace_uploads set created_at=now()-interval '2 hours' where user_id=$1 and status='reserved' returning id", [user])).rows;
  const claimed = (await db.query("select * from public.marketplace_upload_cleanup_claim($1,null)", [user])).rows;
  assert.equal(claimed.length, clean.length);
  await denied("select public.marketplace_upload_finalize($1,$2,$3)", [user, claimed[0].id, v]);
  for (const item of claimed) await db.query("select public.marketplace_upload_cleanup_finish($1,$2)", [user, item.id]);
  const next = randomUUID();
  await db.query("select public.marketplace_upload_reserve($1,$2,'logo',100)", [user, next]);
  await db.query("select public.marketplace_upload_finalize($1,$2,$3)", [user, next, v]);
  assert.equal((await db.query("select * from public.marketplace_upload_cleanup_claim($1,null)", [user])).rows[0].id, logo);
  await denied("select public.marketplace_update_settings('CA',499,3499,200,3,now(),'test')");
  await db.query("reset role");
  for (const role of ["anon", "authenticated"]) {
    const permissions = (await db.query("select has_table_privilege($1,'public.marketplace_admin_security','select') mfa,has_table_privilege($1,'public.marketplace_uploads','insert') uploads,has_function_privilege($1,'public.marketplace_upload_reserve(uuid,uuid,text,integer)','execute') reserve", [role])).rows[0];
    assert.deepEqual(permissions, { mfa: false, uploads: false, reserve: false });
  }
  await db.query("rollback"); assert.equal(await fingerprint(), before);
  console.log("PASS: countdown database lock, upload quotas, ownership, reservation cleanup, replaced-logo safety and private MFA permissions; fixtures rolled back.");
} catch (error) { console.error("Hardening database check failed:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "ASSERTION_FAILED"); process.exitCode = 1; }
finally { if (db) { await db.query("rollback").catch(() => {}); if (mode === "hosted") await db.end(); else await db.close(); } }
