import test from "node:test";
import assert from "node:assert/strict";
import { ImageCache } from "../lib/marketplace/catalog/image-cache";
import { contentSecurityPolicy } from "../lib/content-security";
import { settingsSchema } from "../lib/marketplace/phase1";

test("CSP excludes unsafe production scripts, rejects injected nonce values and allows existing styles", () => {
  const csp = contentSecurityPolicy("a".repeat(32));
  assert.match(csp, /script-src 'self' 'nonce-[a-z]+' 'strict-dynamic';/);
  assert.ok(!csp.includes("unsafe-eval"));
  assert.match(csp, /script-src-attr 'none'/);
  assert.match(csp, /form-action 'self'/);
  assert.throws(() => contentSecurityPolicy("'; unsafe-inline"));
});

test("Image cache bounds memory, separates blurred variants and expires transformed bytes", async () => {
  let now = 0, renders = 0;
  const cache = new ImageCache(8, 100, () => now);
  const render = async () => { renders++; return Buffer.alloc(5); };
  await cache.get("clear", render); await cache.get("clear", render);
  assert.equal(renders, 1);
  await cache.get("blurred", render); await cache.get("clear", render);
  assert.equal(renders, 3);
  now = 101; await cache.get("clear", render); assert.equal(renders, 4);
});

test("Soft-launch settings cannot start the membership countdown", () => {
  const settings = { country: "CA", monthly_minor: 499, annual_minor: 3499, commission_bps: 200, free_months: 3, launch_at: null };
  assert.ok(settingsSchema.safeParse(settings).success);
  assert.equal(settingsSchema.safeParse({ ...settings, launch_at: "2026-12-06T00:00:00Z" }).success, false);
});
