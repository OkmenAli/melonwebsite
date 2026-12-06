import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { randomUUID, createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";

const [envFile, driver] = process.argv.slice(2);
let db, stage = "connect";
try {
  loadEnvFile(envFile);
  const ref = "numdnllmjjklhmuajynq";
  const url = new URL(process.env.MARKETPLACE_DATABASE_URL);
  assert.equal(new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, `${ref}.supabase.co`);
  assert.ok(url.hostname === `db.${ref}.supabase.co` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${ref}`));
  url.search = "";
  const { default: pg } = await import(pathToFileURL(driver).href);
  const cert = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
  assert.ok(cert.ok);
  db = new pg.Client({ connectionString: url.toString(), ssl: { ca: await cert.text(), rejectUnauthorized: true }, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
  await db.connect();
  const waitlistHash = async () => createHash("sha256").update(JSON.stringify((await db.query("select to_jsonb(t) as r from public.marketplace_waitlist_registrations t order by to_jsonb(t)::text")).rows)).digest("hex");
  const before = await waitlistHash();
  const usersBefore = Number((await db.query("select count(*) as n from auth.users")).rows[0].n);
  await db.query("begin");
  // Exercise the proposed migration without persisting any schema or fixture changes.
  if (!(await db.query("select to_regprocedure('public.marketplace_public_rows_internal(text)') as fn")).rows[0].fn)
    await db.query(await readFile("supabase/migrations/202612060008_marketplace_coming_soon.sql", "utf8"));
  const rejected = async (sql, args = []) => {
    await db.query("savepoint reject_check");
    let denied = false;
    try { await db.query(sql, args); } catch { denied = true; }
    await db.query("rollback to savepoint reject_check");
    assert.ok(denied);
  };
  const users = [randomUUID(), randomUUID(), randomUUID()];
  for (const [i, id] of users.entries()) await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)", [id, `rollback-test-${id}@example.com`, i === 2 ? null : new Date()]);
  const details = { businessName: "ROLLBACK ONLY TEST", businessType: "Farm", representativeName: "Test", position: "Owner", email: "rollback-only@example.com", phone: "4165550100", country: "CA", address: "Test", city: "Toronto", region: "ON", postalCode: "M5V1A1", description: "Transactional test", shipsTo: ["CA", "US"] };
  await db.query("set local role service_role");
  await rejected("select public.marketplace_save_application($1,'Test',$2,1,true,'phase1-2026-12-04')", [users[2], details]);
  const businesses = [];
  stage = "save-and-approve";
  for (const user of users.slice(0, 2)) {
    const a = (await db.query("select * from public.marketplace_save_application($1,'Test',$2,1,true,'phase1-2026-12-04')", [user, details])).rows[0];
    assert.equal(a.status, "submitted");
    assert.ok(a.consent_at);
    await db.query("select public.marketplace_review_application($1,$2,'approved','','release-audit')", [a.id, a.version]);
    businesses.push(a.id);
  }
  assert.ok((await db.query("select * from public.marketplace_memberships where business_id=any($1)", [businesses])).rows.every(m => m.status === "prelaunch" && m.free_starts_at === null && m.free_expires_at === null && !m.auto_enroll));
  assert.ok((await db.query("select * from public.marketplace_settings")).rows.every(s => s.launch_at === null && !s.pricing_approved));
  const image = randomUUID();
  stage = "catalogue";
  await db.query("insert into public.marketplace_catalog_assets(id,business_id,object_path,bytes,mime) values($1,$2,$3,100,'image/png')", [image, businesses[0], `rollback/${image}.png`]);
  const payload = { name: "ROLLBACK ONLY PRODUCT", category: "category-4", images: [image], claims: [], markets: [{ country: "CA", currency: "CAD", price_minor: 500, inventory: 0, available: true }] };
  const save = async (user, id, version, p = payload) => (await db.query("select * from public.marketplace_catalog_save($1,$2,'product',$3,$4,'submit')", [user, id, version, p])).rows[0];
  let product = await save(users[0], null, 0);
  await rejected("select public.marketplace_catalog_save($1,$2,'product',$3,$4,'save')", [users[1], product.id, product.version, payload]);
  await rejected("select public.marketplace_catalog_save($1,null,'product',0,$2,'save')", [users[1], payload]);
  product = (await db.query("select * from public.marketplace_catalog_review($1,$2,'publish','',false,'release-audit')", [product.id, product.version])).rows[0];
  const browse = async country => (await db.query("select public.marketplace_browse($1) as r", [{ country, page: 1 }])).rows[0].r;
  const ca = await browse("CA"), us = await browse("US");
  assert.ok(ca.products.some(p => p.id === product.id && p.payload.markets[0].currency === "CAD" && p.in_stock === false));
  assert.ok(!us.products.some(p => p.id === product.id));
  product = await save(users[0], product.id, product.version, { ...payload, comingSoon: true, hidePrice: true, blurImages: true });
  product = (await db.query("select * from public.marketplace_catalog_review($1,$2,'publish','',false,'release-audit')", [product.id, product.version])).rows[0];
  const hidden = (await browse("CA")).products.find(p => p.id === product.id);
  assert.equal(hidden.payload.markets[0].price_minor, 0);
  assert.equal(hidden.payload.markets[0].compare_at_minor, null);
  assert.equal(hidden.payload.blurImages, true);
  assert.equal(hidden.in_stock, false);
  assert.equal(product.published.markets[0].price_minor, 500);
  product = await save(users[0], product.id, product.version, { ...payload, name: "UNREVIEWED PRIVATE DRAFT" });
  assert.equal((await browse("CA")).products.find(p => p.id === product.id).payload.name, payload.name);
  await db.query("reset role");
  stage = "permission-checks";
  const tables = (await db.query("select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and starts_with(c.relname,'marketplace_')")).rows;
  assert.ok(tables.every(t => t.relrowsecurity));
  for (const role of ["anon", "authenticated"]) {
    assert.equal((await db.query("select has_function_privilege($1,'public.marketplace_public_rows_internal(text)','execute') as allowed", [role])).rows[0].allowed, false);
    const rights = (await db.query("select has_function_privilege($1,'public.marketplace_catalog_review(uuid,integer,text,text,boolean,text)','execute') as review,has_function_privilege($1,'public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)','execute') as write,has_table_privilege($1,'public.marketplace_waitlist_registrations','select') as waitlist", [role])).rows[0];
    assert.deepEqual(rights, { review: false, write: false, waitlist: false });
  }
  await db.query("set local role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [users[1]]);
  assert.equal((await db.query("select * from public.marketplace_catalog where business_id=$1", [businesses[0]])).rowCount, 0);
  assert.equal((await db.query("select * from public.marketplace_catalog_assets where business_id=$1", [businesses[0]])).rowCount, 0);
  assert.equal((await db.query("select * from public.marketplace_applications where user_id=$1", [users[0]])).rowCount, 0);
  await rejected("update public.marketplace_applications set status='approved'");
  await rejected("select * from public.marketplace_admin_events");
  await db.query("reset role");
  const buckets = (await db.query("select id,public,file_size_limit,allowed_mime_types from storage.buckets")).rows;
  assert.equal(buckets.length, 6);
  for (const id of ["pending-uploads", "seller-documents"]) assert.equal(buckets.find(b => b.id === id)?.public, false);
  assert.ok((await db.query("select 1 from pg_policies where schemaname='storage' and policyname='marketplace_reserved_buckets_guard' and permissive='RESTRICTIVE'")).rowCount === 1);
  await db.query("rollback");
  assert.equal(await waitlistHash(), before);
  assert.equal(Number((await db.query("select count(*) as n from auth.users")).rows[0].n), usersBefore);
  await writeFile(".migration-private/hosted-marketplace-release-db.json", JSON.stringify({ verifiedAt: new Date().toISOString(), rollbackOnly: true, crossBusinessIsolation: true, approvalAndPublication: true, countryVisibilityAndZeroStock: true, membershipCountdownDisabled: true, waitlistUnchanged: true, rlsTables: tables.length }));
  console.log("PASS: hosted application/approval/publication RPCs, cross-business RLS, private assets, country filtering, zero-stock visibility, disabled membership countdown and unchanged waitlist. All synthetic rows rolled back; this is not an email/browser test.");
} catch (error) {
  if (/^permission denied for (table|sequence|schema) [a-z_]+$/.test(error.message ?? "")) console.error(error.message);
  console.error("Hosted release checks failed at", stage, ". Sanitized code:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "ASSERTION_FAILED");
  process.exitCode = 1;
} finally { if (db) { await db.query("rollback").catch(() => {}); await db.end(); } }
