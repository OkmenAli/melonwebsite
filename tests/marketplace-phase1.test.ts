import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applicationSchema,
  emptyApplication,
  validateSubmission,
  canTransition,
  currencyFor,
  settingsSchema,
} from "../lib/marketplace/phase1";
import sharp from "sharp";
import { sanitizeLogo, maxLogoBytes } from "../lib/marketplace/logo";
const valid = {
  ...emptyApplication,
  businessName: "Test farm",
  businessType: "Farm" as const,
  representativeName: "Test Seller",
  position: "Owner",
  email: "seller@example.com",
  phone: "+1 416 555 0100",
  address: "123 Test Road",
  city: "Toronto",
  region: "ON",
  postalCode: "M5V 1A1",
  description: "A local farm.",
  shipsTo: ["CA", "US"] as ("CA" | "US")[],
};
test("drafts allow incomplete fields but submissions require complete business information", () => {
  assert.ok(applicationSchema.safeParse(emptyApplication).success);
  assert.ok(validateSubmission(emptyApplication));
  assert.equal(validateSubmission(valid), null);
  assert.ok(validateSubmission({ ...valid, email: "bad" }));
  assert.ok(validateSubmission({ ...valid, shipsTo: [] }));
  assert.ok(validateSubmission({ ...valid, postalCode: "12345" }));
  assert.equal(
    validateSubmission({ ...valid, country: "US", postalCode: "10001" }),
    null,
  );
});
test("server input rejects role/status injection and unsafe URLs", () => {
  assert.equal(
    applicationSchema.safeParse({ ...valid, status: "approved" }).success,
    false,
  );
  assert.equal(
    applicationSchema.safeParse({ ...valid, website: "javascript:alert(1)" })
      .success,
    false,
  );
  assert.equal(
    applicationSchema.safeParse({ ...valid, logo_path: "other/logo.png" })
      .success,
    false,
  );
});
test("only supported admin transitions; no draft self approval", () => {
  assert.equal(canTransition("draft", "approved"), false);
  assert.equal(canTransition("submitted", "approved"), true);
  assert.equal(canTransition("approved", "suspended"), true);
  assert.equal(canTransition("rejected", "approved"), false);
  assert.equal(canTransition("suspended", "approved"), true);
});
test("country pricing never converts currencies and remains nullable", () => {
  assert.equal(currencyFor("CA"), "CAD");
  assert.equal(currencyFor("US"), "USD");
  assert.ok(
    settingsSchema.safeParse({
      country: "CA",
      monthly_minor: null,
      annual_minor: null,
      commission_bps: 200,
      free_months: 3,
      launch_at: null,
    }).success,
  );
  assert.equal(
    settingsSchema.safeParse({
      country: "CA",
      monthly_minor: -1,
      annual_minor: null,
      commission_bps: 200,
      free_months: 3,
      launch_at: null,
    }).success,
    false,
  );
});
test("seller auth routes are separate from mobile callback and use verified server identity", () => {
  const source = readFileSync("lib/marketplace/seller-server.ts", "utf8");
  assert.ok(source.includes("auth.getUser()"));
  assert.ok(source.includes("email_confirmed_at"));
  assert.ok(source.includes("previewEnvironmentAllowed(process.env)"));
  const mobile = readFileSync("app/auth/callback/page.tsx", "utf8");
  assert.ok(mobile.includes("melon://auth/callback"));
  const auth = readFileSync("app/api/seller/auth/route.ts", "utf8");
  assert.ok(readFileSync('lib/marketplace/seller-auth.ts','utf8').includes("/seller/confirm"));
  assert.ok(auth.includes("sameOrigin(request)"));
});
test("logos reject fake images, SVG, mismatched types and oversized uploads", async () => {
  await assert.rejects(
    sanitizeLogo(Buffer.from('<svg onload="alert(1)"/>'), "image/svg+xml"),
  );
  await assert.rejects(
    sanitizeLogo(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"),
  );
  await assert.rejects(
    sanitizeLogo(Buffer.alloc(maxLogoBytes + 1), "image/png"),
  );
  const png = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 4,
      background: { r: 0, g: 128, b: 0, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  await assert.rejects(sanitizeLogo(png, "image/jpeg"));
  const clean = await sanitizeLogo(
    Buffer.concat([png, Buffer.from("untrusted trailer")]),
    "image/png",
  );
  assert.equal(clean.includes(Buffer.from("untrusted trailer")), false);
  assert.equal((await sharp(clean).metadata()).hasAlpha, true);
});
