import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(pathToFileURL(process.argv[2]).href),
  db = new PGlite();
try {
  await db.exec(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;grant usage on schema auth,public to anon,authenticated,service_role;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);grant select on auth.users to service_role;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
  );
  for (const f of [
    "202612040003_marketplace_phase1.sql",
    "202612040004_marketplace_catalog.sql",
    "202612040005_marketplace_browsing.sql",
    "202612060008_marketplace_coming_soon.sql",
  ])
    await db.exec(await readFile(`supabase/migrations/${f}`, "utf8"));
  const owner = "11111111-1111-4111-8111-111111111111";
  await db.query("insert into auth.users values($1,now())", [owner]);
  await db.exec("set role service_role");
  const details = {
    businessName: "Public farm",
    businessType: "Farm",
    representativeName: "PRIVATE OWNER",
    position: "Owner",
    email: "private@example.com",
    phone: "4165550100",
    country: "CA",
    address: "PRIVATE ADDRESS",
    city: "Toronto",
    region: "ON",
    postalCode: "M5V1A1",
    description: "Farm",
    shipsTo: ["CA", "US"],
  };
  const app = (
    await db.query(
      "select * from marketplace_save_application($1,$2,$3,1,true,$4)",
      [owner, "Owner", details, "phase1-2026-12-04"],
    )
  ).rows[0];
  await db.query(
    "select * from marketplace_review_application($1,$2,'under_review','','test')",
    [app.id, app.version],
  );
  await db.query(
    "select * from marketplace_review_application($1,$2,'approved','','test')",
    [app.id, app.version + 1],
  );
  const base = {
    name: "Maple oats",
    brand: "Public Farm",
    description: "Whole grain breakfast",
    category: "category-1",
    subcategory: "",
    claims: ["Organic", "Vegan"],
    images: [],
    sku: "PRIVATE SKU",
    shippingOrigin: "PRIVATE ADDRESS",
    markets: [
      {
        country: "CA",
        currency: "CAD",
        price_minor: 1200,
        inventory: 5,
        available: true,
      },
      {
        country: "US",
        currency: "USD",
        price_minor: 900,
        inventory: 8,
        available: true,
      },
    ],
  };
  const ids = [];
  for (let i = 0; i < 27; i++) {
    const e = (
      await db.query(
        "select * from marketplace_catalog_save($1,null,'product',0,$2,'submit')",
        [owner, { ...base, name: i ? `Oats ${i}` : base.name }],
      )
    ).rows[0];
    await db.query(
      "select * from marketplace_catalog_review($1,$2,'publish','',true,'test')",
      [e.id, e.version],
    );
    ids.push(e.id);
  }
  const q = {
    country: "CA",
    q: "",
    category: "",
    subcategory: "",
    claim: "",
    producer: "",
    available: "",
    min: 0,
    max: 1000000,
    sort: "relevance",
    page: 1,
    brand: "",
  };
  const browse = async (overrides) =>
    (
      await db.query("select marketplace_browse($1) data", [
        { ...q, ...overrides },
      ])
    ).rows[0].data;
  let r = await browse({});
  assert.equal(r.total, 27);
  assert.equal(r.products.length, 24);
  assert.equal((await browse({ page: 2 })).products.length, 3);
  assert.equal(r.products[0].payload.markets.length, 1);
  assert.equal(r.products[0].payload.markets[0].currency, "CAD");
  assert.equal(r.products[0].payload.markets[0].inventory, 0);
  assert.equal(r.products[0].in_stock, true);
  assert.ok(!JSON.stringify(r).includes("PRIVATE"));
  assert.ok(!JSON.stringify(r).includes("private@example.com"));
  assert.equal(
    (await browse({ country: "US" })).products[0].payload.markets[0]
      .price_minor,
    900,
  );
  assert.equal((await browse({ q: "maple" })).total, 1);
  assert.equal((await browse({ claim: "Halal" })).total, 0);
  assert.equal(
    (await browse({ claim: "Organic", producer: "farm" })).total,
    27,
  );
  assert.equal((await browse({ min: 13 })).total, 0);
  assert.equal((await browse({ available: "out_of_stock" })).total, 0);
  await db.query(
    "update marketplace_catalog set published=published || $2::jsonb where id=$1",
    [ids[0], JSON.stringify({ comingSoon: true, hidePrice: true, blurImages: true })],
  );
  const hidden = (await browse({ q: "maple" })).products[0];
  assert.equal(hidden.in_stock, false);
  assert.equal(hidden.payload.comingSoon, true);
  assert.equal(hidden.payload.blurImages, true);
  assert.equal(hidden.payload.markets[0].price_minor, 0);
  assert.equal(hidden.payload.markets[0].compare_at_minor, null);
  assert.equal((await browse({ q: "maple", min: 12, max: 12 })).total, 0);
  assert.equal((await browse({ q: "maple", country: "US" })).products[0].payload.markets[0].price_minor, 0);
  assert.equal((await browse({ q: "maple", available: "in_stock" })).total, 0);
  assert.equal((await browse({ q: "maple", available: "out_of_stock" })).total, 1);
  await db.query(
    "update marketplace_catalog set published=published || $2::jsonb where id=$1",
    [ids[0], JSON.stringify({ comingSoon: true, hidePrice: false, blurImages: false })],
  );
  assert.equal((await browse({ q: "maple" })).products[0].payload.markets[0].price_minor, 1200);
  const version = (
    await db.query("select version from marketplace_catalog where id=$1", [
      ids[0],
    ])
  ).rows[0].version;
  await db.query("select marketplace_feature($1,$2,false,'test')", [
    ids[0],
    version,
  ]);
  await assert.rejects(
    db.query("select marketplace_feature($1,$2,true,'test')", [
      ids[0],
      version,
    ]),
  );
  assert.equal(
    (
      await db.query("select featured from marketplace_catalog where id=$1", [
        ids[0],
      ])
    ).rows[0].featured,
    false,
  );
  await db.query("select marketplace_home_save($1,'test')", [
    {
      country: "CA",
      enabled: true,
      title: "Local essentials",
      description: "Independent makers",
      sections: ["categories", "recent"],
    },
  ]);
  assert.equal((await browse({})).content.title, "Local essentials");
  await db.query(
    "update marketplace_catalog set draft=jsonb_set(draft,'{name}','\"PRIVATE REVISION\"'),status='pending_review' where id=$1",
    [ids[0]],
  );
  assert.equal((await browse({ q: "maple" })).total, 1);
  assert.equal((await browse({ q: "PRIVATE" })).total, 0);
  await db.query(
    "update marketplace_catalog set visible=false,status='suspended' where id=$1",
    [ids[0]],
  );
  assert.equal((await browse({ q: "maple" })).total, 0);
  await db.exec(
    "update marketplace_categories set active=false where id='category-1'",
  );
  assert.equal((await browse({})).total, 0);
  await db.exec(
    "update marketplace_categories set active=true where id='category-1'",
  );
  await db.exec(
    "update marketplace_home_content set enabled=false where country='US'",
  );
  assert.equal((await browse({ country: "US" })).total, 0);
  assert.equal((await browse({})).total, 26);
  await db.query(
    "update marketplace_businesses set status='suspended' where id=$1",
    [app.id],
  );
  assert.equal((await browse({})).total, 0);
  await db.exec("reset role;set role anon");
  await assert.rejects(db.query("select * from marketplace_catalog"));
  await assert.rejects(db.query("select * from marketplace_public_rows('CA')"));
  await assert.rejects(db.query("select * from marketplace_public_rows_internal('CA')"));
  await assert.rejects(db.query("select marketplace_browse($1)", [q]));
  await assert.rejects(db.query("select * from marketplace_home_content"));
  console.log(
    "PASS: Phase 3 SQL, pagination, CA/USD prices, search, claims, price and producer filters, private projections, approved snapshot isolation, unpublication, category and seller suspension, country visibility, anonymous permission denial. No hosted changes.",
  );
} finally {
  await db.close();
}
