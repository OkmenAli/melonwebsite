import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
// In-memory PostgreSQL only. This script never reads credentials or connects remotely.
const driver = process.argv[2];
if (!driver)
  throw new Error("Pass the local @electric-sql/pglite dist/index.js path.");
const { PGlite } = await import(pathToFileURL(driver).href);
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; grant usage on schema auth,public to anon,authenticated,service_role;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
grant select on auth.users to service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  await db.exec(
    await readFile(
      "supabase/migrations/202612040003_marketplace_phase1.sql",
      "utf8",
    ),
  );
  const a = "11111111-1111-4111-8111-111111111111",
    b = "22222222-2222-4222-8222-222222222222",
    unverified = "33333333-3333-4333-8333-333333333333";
  await db.query(
    "insert into auth.users values ($1,now()),($2,now()),($3,null)",
    [a, b, unverified],
  );
  const details = {
    businessName: "Test farm",
    businessType: "Farm",
    representativeName: "Owner",
    position: "Owner",
    email: "owner@example.com",
    phone: "4165550100",
    country: "CA",
    address: "123 Test Street",
    city: "Toronto",
    region: "ON",
    postalCode: "M5V1A1",
    description: "Test farm",
    shipsTo: ["CA", "US"],
  };
  async function save(user, version, submit = false) {
    return (
      await db.query(
        "select * from public.marketplace_save_application($1,$2,$3,$4,$5,$6)",
        [
          user,
          "Test owner",
          details,
          version,
          submit,
          submit ? "phase1-2026-12-04" : null,
        ],
      )
    ).rows[0];
  }
  await db.exec("set role service_role");
  await assert.rejects(save(unverified, 1));
  let first = await save(a, 1);
  assert.equal(first.status, "draft");
  assert.equal(first.version, 2);
  await assert.rejects(save(a, 1));
  first = await save(a, 2, true);
  assert.equal(first.status, "submitted");
  assert.ok(first.consent_at);
  let second = await save(b, 1);
  assert.notEqual(first.id, second.id);
  await assert.rejects(save(a, 3));
  console.log(
    "PASS: verified-only creation, draft persistence, submission, consent, optimistic concurrency, reviewed draft locking.",
  );
  await db.exec("reset role");
  for (const role of ["anon", "authenticated"]) {
    const rights = (
      await db.query(
        "select has_function_privilege($1,'public.marketplace_review_application(uuid,integer,text,text,text)','execute') as review,has_function_privilege($1,'public.marketplace_save_application(uuid,text,jsonb,integer,boolean,text)','execute') as save,has_table_privilege($1,'public.marketplace_applications','update') as write",
        [role],
      )
    ).rows[0];
    assert.deepEqual(rights, { review: false, save: false, write: false });
  }
  await db.exec(`set role authenticated; set "request.jwt.claim.sub"='${a}'`);
  assert.equal(
    (await db.query("select * from public.marketplace_applications")).rows
      .length,
    1,
  );
  assert.equal(
    (
      await db.query(
        "select * from public.marketplace_applications where user_id=$1",
        [b],
      )
    ).rows.length,
    0,
  );
  await assert.rejects(
    db.query("update public.marketplace_applications set status='approved'"),
  );
  await assert.rejects(
    db.query("select * from public.marketplace_admin_events"),
  );
  console.log(
    "PASS: cross-business isolation, direct mutation denial, admin audit isolation and self-approval denial.",
  );
  await db.exec("reset role;set role service_role");
  await db.query(
    "select public.marketplace_review_application($1,$2,$3,$4,$5)",
    [first.id, 3, "approved", "Welcome", "admin@example.com"],
  );
  assert.equal(
    (
      await db.query(
        "select status from public.marketplace_businesses where id=$1",
        [first.id],
      )
    ).rows[0].status,
    "approved",
  );
  let member = (
    await db.query(
      "select * from public.marketplace_memberships where business_id=$1",
      [first.id],
    )
  ).rows[0];
  assert.equal(member.free_starts_at, null);
  assert.equal(member.auto_enroll, false);
  await db.query(
    "select public.marketplace_update_settings($1,$2,$3,$4,$5,$6,$7)",
    ["CA", null, null, 200, 3, "2027-06-01T00:00:00Z", "admin@example.com"],
  );
  member = (
    await db.query(
      "select * from public.marketplace_memberships where business_id=$1",
      [first.id],
    )
  ).rows[0];
  assert.ok(
    new Date(member.free_starts_at).toISOString().startsWith("2027-06-01"),
  );
  assert.ok(
    new Date(member.free_expires_at).toISOString().startsWith("2027-09-01"),
  );
  await assert.rejects(
    db.query(
      "select public.marketplace_update_settings($1,$2,$3,$4,$5,$6,$7)",
      ["CA", null, null, 200, 3, "2028-01-01T00:00:00Z", "admin@example.com"],
    ),
  );
  await db.query(
    "select public.marketplace_review_application($1,$2,$3,$4,$5)",
    [first.id, 4, "suspended", "Review needed", "admin@example.com"],
  );
  assert.equal(
    (
      await db.query(
        "select status from public.marketplace_businesses where id=$1",
        [first.id],
      )
    ).rows[0].status,
    "suspended",
  );
  await assert.rejects(
    db.query("select public.marketplace_review_application($1,$2,$3,$4,$5)", [
      second.id,
      2,
      "approved",
      "Invalid",
      "admin@example.com",
    ]),
  );
  second = await save(b, 2, true);
  await db.query(
    "select public.marketplace_review_application($1,$2,$3,$4,$5)",
    [second.id, 3, "rejected", "Not eligible", "admin@example.com"],
  );
  assert.equal(
    (
      await db.query(
        "select * from public.marketplace_businesses where id=$1",
        [second.id],
      )
    ).rows.length,
    0,
  );
  const settings = (
    await db.query("select * from public.marketplace_settings order by country")
  ).rows;
  assert.equal(settings[0].currency, "CAD");
  assert.equal(settings[1].currency, "USD");
  assert.ok(
    settings.every((s) => s.monthly_minor === null && !s.pricing_approved),
  );
  console.log(
    "PASS: approval, rejection, suspension, unapproved pricing, country currencies, launch-based membership dates and no paid enrollment.",
  );
} catch (error) {
  console.error("Local database test failed:", error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
