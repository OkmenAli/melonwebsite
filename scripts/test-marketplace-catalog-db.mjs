import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
try {
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;grant usage on schema auth,public to anon,authenticated,service_role;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);grant select on auth.users to service_role;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
  );
  for (const f of [
    "202612040003_marketplace_phase1.sql",
    "202612040004_marketplace_catalog.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${f}`, "utf8"));
  const a = "11111111-1111-4111-8111-111111111111",
    b = "22222222-2222-4222-8222-222222222222";
  await db.query("insert into auth.users values($1,now()),($2,now())", [a, b]);
  const details = {
    businessName: "Test farm",
    businessType: "Farm",
    representativeName: "Owner",
    position: "Owner",
    email: "owner@example.com",
    phone: "4165550100",
    country: "CA",
    address: "123 Test Road",
    city: "Toronto",
    region: "ON",
    postalCode: "M5V1A1",
    description: "Test farm",
    shipsTo: ["CA", "US"],
  };
  await db.exec("set role service_role");
  const businesses = [];
  for (const user of [a, b]) {
    const app = (
      await db.query(
        "select * from marketplace_save_application($1,$2,$3,1,true,$4)",
        [user, "Owner", details, "phase1-2026-12-04"],
      )
    ).rows[0];
    await db.query(
      "select * from marketplace_review_application($1,$2,$3,$4,$5)",
      [app.id, app.version, "under_review", "", "test"],
    );
    await db.query(
      "select * from marketplace_review_application($1,$2,$3,$4,$5)",
      [app.id, app.version + 1, "approved", "", "test"],
    );
    businesses.push(app.id);
  }
  assert.deepEqual(
    (
      await db.query(
        "select approved_countries from marketplace_businesses where id=$1",
        [businesses[0]],
      )
    ).rows[0].approved_countries,
    ["CA", "US"],
  );
  const image = "33333333-3333-4333-8333-333333333333";
  await db.query(
    "insert into marketplace_catalog_assets(id,business_id,object_path,bytes,mime) values($1,$2,$3,100,$4)",
    [image, businesses[0], "catalog/test.png", "image/png"],
  );
  const payload = {
    name: "Original",
    images: [image],
    markets: [
      {
        country: "CA",
        currency: "CAD",
        price_minor: 500,
        inventory: 3,
        available: true,
      },
    ],
    category: "category-4",
  };
  const save = async (user, id, version, p = payload, action = "save") =>
    (
      await db.query(
        "select * from marketplace_catalog_save($1,$2,$3,$4,$5,$6)",
        [user, id, "product", version, p, action],
      )
    ).rows[0];
  let e = await save(a, null, 0, payload, "submit");
  assert.equal(e.status, "pending_review");
  await assert.rejects(save(b, e.id, e.version));
  await assert.rejects(save(a, e.id, 1));
  await assert.rejects(save(b, null, 0));
  const review = async (decision) =>
    (
      await db.query(
        "select * from marketplace_catalog_review($1,$2,$3,$4,false,$5)",
        [e.id, e.version, decision, "Review note", "admin"],
      )
    ).rows[0];
  e = await review("publish");
  assert.equal(e.visible, true);
  await db.query("select marketplace_catalog_activity_add($1,$2,false)", [
    e.id,
    "CA",
  ]);
  await db.query("select marketplace_catalog_activity_add($1,$2,true)", [
    e.id,
    "CA",
  ]);
  const activity = (
    await db.query(
      "select views,interest from marketplace_catalog_activity where entry_id=$1",
      [e.id],
    )
  ).rows[0];
  assert.equal(Number(activity.views), 1);
  assert.equal(Number(activity.interest), 1);
  e = await save(a, e.id, e.version, { ...payload, name: "Unreviewed" });
  assert.equal(e.published.name, "Original");
  assert.equal(e.visible, true);
  e = await save(a, e.id, e.version, e.draft, "submit");
  e = await review("reject");
  assert.equal(e.published.name, "Original");
  assert.equal(e.visible, true);
  e = await review("suspend");
  assert.equal(e.visible, false);
  await assert.rejects(
    db.query("select marketplace_catalog_activity_add($1,$2,false)", [
      e.id,
      "CA",
    ]),
  );
  await assert.rejects(save(a, e.id, e.version));
  await db.exec("reset role");
  for (const role of ["anon", "authenticated"]) {
    const r = (
      await db.query(
        "select has_function_privilege($1,'marketplace_catalog_review(uuid,integer,text,text,boolean,text)','execute') as review,has_table_privilege($1,'marketplace_catalog','update') as write",
        [role],
      )
    ).rows[0];
    assert.deepEqual(r, { review: false, write: false });
  }
  await db.exec(`set role authenticated;set "request.jwt.claim.sub"='${b}'`);
  assert.equal(
    (await db.query("select * from marketplace_catalog")).rows.length,
    0,
  );
  assert.equal(
    (await db.query("select * from marketplace_catalog_assets")).rows.length,
    0,
  );
  await assert.rejects(db.query("select * from marketplace_catalog_events"));
  await db.exec(
    `reset role;set role authenticated;set "request.jwt.claim.sub"='${a}'`,
  );
  assert.equal(
    (await db.query("select * from marketplace_catalog")).rows.length,
    1,
  );
  await db.exec("reset role;set role service_role");
  await assert.rejects(
    save(a, null, 0, {
      ...payload,
      markets: [
        { country: "GB", currency: "GBP", price_minor: 5, inventory: 0 },
      ],
    }),
  );
  await assert.rejects(
    db.query(
      "select marketplace_membership_extend($1,now()+interval '1 year',$2,$3)",
      [businesses[0], "No prelaunch countdown", "admin"],
    ),
  );
  await db.query("select marketplace_category_save($1,$2)", [
    {
      id: "subcategory-test",
      name: "Test subcategory",
      parent_id: "category-1",
      food: true,
      active: true,
      sort_order: 0,
    },
    "admin",
  ]);
  await assert.rejects(
    db.query("select marketplace_category_save($1,$2)", [
      {
        id: "nested-test",
        name: "Invalid nested category",
        parent_id: "subcategory-test",
        food: true,
        active: true,
        sort_order: 0,
      },
      "admin",
    ]),
  );
  await db.exec(
    `reset role;create schema storage;grant usage on schema storage to anon,authenticated,service_role;create table storage.objects(id uuid default gen_random_uuid(),bucket_id text);alter table storage.objects enable row level security;grant all on storage.objects to anon,authenticated,service_role;create policy broad_test_policy on storage.objects for all to anon,authenticated using(true) with check(true);insert into storage.objects(bucket_id) values('pending-uploads'),('seller-documents'),('website-assets'),('unrelated');`,
  );
  await db.exec(
    await readFile(
      "supabase/migrations/202612040002_storage_guard.sql",
      "utf8",
    ),
  );
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    assert.deepEqual(
      (await db.query("select bucket_id from storage.objects")).rows,
      [{ bucket_id: "unrelated" }],
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id) values('pending-uploads')",
      ),
    );
    await db.exec("reset role");
  }
  console.log(
    "PASS: catalog migration, ownership, RLS, private assets, optimistic concurrency, review authorization, published snapshots, suspension, country restrictions, prelaunch extension protection.",
  );
  console.log(
    "PASS: aggregate activity, category audit/parent constraints, and restrictive storage policy deny pending uploads and private documents even with a broad permissive policy.",
  );
} finally {
  await db.close();
}
