// Run against a temporary local PGlite install, never the hosted database.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage; grant usage on schema storage to anon,authenticated,service_role;
    create table storage.objects(id serial primary key,bucket_id text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon,authenticated,service_role;
    create policy existing_broad_policy on storage.objects for all to anon,authenticated using(true) with check(true);`);
  for (const file of ["202612040001_waitlist.sql", "202612040002_storage_guard.sql"]) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
  }
  const id = "a".repeat(64), path = `marketplace-waitlist/v1/registrations/${id}.json`;
  const record = { id, role: "buyer", email: "test@example.com", country: "Canada", businessName: "", category: "", businessLink: "", signupAt: "2026-12-04T00:00:00Z", consentAt: "2026-12-04T00:00:00Z", consentText: "original consent", consentVersion: "v1", unsubscribedAt: null };
  await db.exec("set role service_role");
  const write = (p, v, etag = null, ttl = null) => db.query("select public.waitlist_write($1,$2::jsonb,$3,$4)", [p, JSON.stringify(v), etag, ttl]);
  const read = async (p) => (await db.query("select public.waitlist_read($1) as result", [p])).rows[0].result;
  await write(path, record);
  assert.deepEqual((await read(path)).value, record);
  await assert.rejects(write(path, record), (e) => e.code === "23505");
  const duplicateId = "b".repeat(64);
  await assert.rejects(write(`marketplace-waitlist/v1/registrations/${duplicateId}.json`, { ...record, id: duplicateId }), (e) => e.code === "23505");
  const etag = (await read(path)).etag;
  await write(path, { ...record, unsubscribedAt: "2026-12-04T01:00:00Z" }, etag);
  await assert.rejects(write(path, record, etag), (e) => e.code === "40001");
  assert.equal((await read(path)).value.unsubscribedAt, "2026-12-04T01:00:00Z");
  console.log("PASS: exact registration preservation, uniqueness and stale-write rejection.");
  const rate = "marketplace-waitlist/v1/rate/0/test.json";
  await write(rate, { count: 1 }, null, 1);
  const rateTag = (await read(rate)).etag;
  const outcomes = await Promise.allSettled([write(rate, { count: 2 }, rateTag, 1), write(rate, { count: 2 }, rateTag, 1)]);
  assert.equal(outcomes.filter((v) => v.status === "fulfilled").length, 1);
  await db.query("update public.marketplace_waitlist_state set expires_at=now()-interval '1 second' where path=$1", [rate]);
  assert.equal(await read(rate), null);
  await write(rate, { count: 1 }, null, 1);
  console.log("PASS: atomic competing updates and expired state replacement.");
  await assert.rejects(db.query("select public.waitlist_remove($1)", [path]));
  const session = "marketplace-waitlist/v1/sessions/test.json";
  await write(session, { expires: Date.now() + 1000 }, null, 1);
  await db.query("select public.waitlist_remove($1)", [session]);
  assert.equal(await read(session), null);
  console.log("PASS: session logout works and registration deletion is blocked by RPC.");
  await db.exec("reset role; insert into storage.objects(bucket_id) values ('seller-documents'),('pending-uploads'),('website-assets'),('other');");
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.marketplace_waitlist_registrations"));
    await assert.rejects(db.query("select public.waitlist_read($1)", [path]));
    await assert.rejects(write(path, record));
    assert.deepEqual((await db.query("select bucket_id from storage.objects")).rows, [{ bucket_id: "other" }]);
    await assert.rejects(db.exec("insert into storage.objects(id,bucket_id) values (99,'pending-uploads')"));
    await db.exec("reset role");
  }
  console.log("PASS: anonymous and authenticated users cannot access waitlist data/RPCs or reserved storage objects, even with a broad existing policy.");
  console.log("All local migration checks passed. No hosted database used.");
} finally { await db.close(); }
