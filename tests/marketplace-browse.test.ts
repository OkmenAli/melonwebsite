import { test } from "node:test";
import assert from "node:assert/strict";
import {
  browseSchema,
  contentSchema,
  defaultContent,
  priceLabel,
  browseHref,
} from "../lib/marketplace/catalog/browse.ts";
import { emptyProduct } from "../lib/marketplace/catalog/model.ts";
test("browsing rejects unsupported countries, invalid ranges and unbounded pagination", () => {
  for (const value of [
    { country: "GB" },
    { page: 0 },
    { page: 1001 },
    { q: "x".repeat(121) },
    { min: 20, max: 10 },
    { claim: "Melon verified" },
  ])
    assert.equal(browseSchema.safeParse(value).success, false);
  assert.equal(browseSchema.parse({ max: "" }).max, 1000000);
});
test("public prices use only the selected country's currency and amount", () => {
  const p = {
    ...emptyProduct,
    markets: [
      {
        country: "CA" as const,
        currency: "CAD" as const,
        price_minor: 1299,
        compare_at_minor: null,
        inventory: 10,
        available: true,
      },
      {
        country: "US" as const,
        currency: "USD" as const,
        price_minor: 899,
        compare_at_minor: null,
        inventory: 10,
        available: true,
      },
    ],
  };
  assert.match(priceLabel(p, "CA"), /CAD.*12\.99/);
  assert.match(priceLabel(p, "US"), /USD.*8\.99/);
  assert.equal(priceLabel(p, "GB"), "Unavailable");
  assert.equal(priceLabel({ ...p, comingSoon: true, hidePrice: true }, "CA"), "Price coming soon");
  assert.match(priceLabel({ ...p, comingSoon: true, hidePrice: false }, "CA"), /CAD.*12\.99/);
  assert.match(priceLabel({ ...p, comingSoon: false, hidePrice: true }, "CA"), /CAD.*12\.99/);
});
test("homepage controls are bounded and reject unknown fields", () => {
  assert.ok(contentSchema.safeParse(defaultContent("CA")).success);
  assert.equal(
    contentSchema.safeParse({ ...defaultContent("CA"), sections: ["private"] })
      .success,
    false,
  );
  assert.equal(
    contentSchema.safeParse({ ...defaultContent("US"), admin: true }).success,
    false,
  );
});
test("marketplace links encode search values and retain country", () => {
  const url = new URL(
    browseHref({ country: "US", q: "oats & honey", page: 2 }),
    "https://themelon.app",
  );
  assert.equal(url.searchParams.get("q"), "oats & honey");
  assert.equal(url.searchParams.get("country"), "US");
});
