import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyProduct,
  productSchema,
  minorUnits,
  validateProduct,
  seedCategories,
  publicPayload,
  membershipLabel,
  type Entry,
} from "../lib/marketplace/catalog/model";
test("membership does not count down before commercial launch and recognizes extensions", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  assert.equal(membershipLabel(null, now), "Free throughout pre-launch");
  assert.equal(
    membershipLabel(
      {
        free_starts_at: "2027-02-01T00:00:00Z",
        free_expires_at: "2027-05-01T00:00:00Z",
        extension_until: null,
      },
      now,
    ),
    "Free throughout pre-launch",
  );
  const m = {
    free_starts_at: "2026-01-01T00:00:00Z",
    free_expires_at: "2026-04-01T00:00:00Z",
    extension_until: null,
  };
  assert.equal(membershipLabel(m, now), "Free period ended");
  assert.equal(
    membershipLabel({ ...m, extension_until: "2027-04-01T00:00:00Z" }, now),
    "Commercial free period",
  );
});
test("prices are integer minor units without currency conversion", () => {
  assert.equal(minorUnits("12.34"), 1234);
  assert.equal(minorUnits("4.9"), 490);
  for (const v of ["1.001", "-1", "1e3", "NaN"])
    assert.throws(() => minorUnits(v));
  assert.equal(
    productSchema.safeParse({
      ...emptyProduct,
      markets: [
        {
          country: "CA",
          currency: "USD",
          price_minor: 100,
          compare_at_minor: null,
          inventory: 0,
          available: true,
        },
      ],
    }).success,
    false,
  );
});
test("country, category and food requirements cannot be bypassed", () => {
  const p = {
    ...emptyProduct,
    name: "Food",
    brand: "Farm",
    description: "Food",
    size: "1 kg",
    category: "category-1",
    images: ["11111111-1111-4111-8111-111111111111"],
    markets: [
      {
        country: "US" as const,
        currency: "USD" as const,
        price_minor: 500,
        compare_at_minor: null,
        inventory: 10,
        available: true,
      },
    ],
  };
  assert.throws(() => validateProduct(p, ["CA"], seedCategories, false));
  assert.throws(() => validateProduct(p, ["US"], seedCategories, true));
  validateProduct(
    { ...p, category: "category-4" },
    ["US"],
    seedCategories,
    true,
  );
  assert.throws(() =>
    validateProduct(
      { ...p, category: "invalid" },
      ["US"],
      seedCategories,
      false,
    ),
  );
});
test("published snapshot remains unchanged during drafts and rejected edits", () => {
  const old = { ...emptyProduct, name: "Approved" },
    draft = { ...emptyProduct, name: "Unapproved" };
  const e = {
    kind: "product",
    visible: true,
    published: old,
    draft,
    status: "draft",
  } as Entry;
  assert.equal((publicPayload(e) as typeof old).name, "Approved");
  assert.equal(
    (publicPayload({ ...e, status: "rejected" }) as typeof old).name,
    "Approved",
  );
  assert.equal(publicPayload({ ...e, status: "suspended" }), null);
  assert.equal(publicPayload({ ...e, kind: "profile" }), null);
});
test("products allow three images but reject a fourth", () => {
  const images = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
  ];
  assert.equal(productSchema.safeParse({ ...emptyProduct, images: images.slice(0, 3) }).success, true);
  assert.equal(productSchema.safeParse({ ...emptyProduct, images }).success, false);
});
test("images, duplicate markets and untrusted extra fields are rejected", () => {
  assert.equal(
    productSchema.safeParse({ ...emptyProduct, images: ["../../private"] })
      .success,
    false,
  );
  assert.equal(
    productSchema.safeParse({ ...emptyProduct, visible: true }).success,
    false,
  );
  const m = {
    country: "CA",
    currency: "CAD",
    price_minor: 500,
    compare_at_minor: 100,
    inventory: 1,
    available: true,
  };
  assert.equal(
    productSchema.safeParse({ ...emptyProduct, markets: [m] }).success,
    false,
  );
});
