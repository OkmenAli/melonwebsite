import test from "node:test";
import assert from "node:assert/strict";
import { previewEnvironmentAllowed, productionMarketplaceHost } from "../lib/marketplace/environment";

test("preview access fails closed for production database and Blob even with opt-in", () => {
  const env = { VERCEL_ENV: "preview", MARKETPLACE_PREVIEW_ISOLATED: "true", WAITLIST_STORAGE: "supabase", NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL: `https://${productionMarketplaceHost}` };
  assert.equal(previewEnvironmentAllowed(env), false);
  assert.equal(previewEnvironmentAllowed({ ...env, NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL: "https://isolated-test.supabase.co", WAITLIST_STORAGE: "blob" }), false);
  assert.equal(previewEnvironmentAllowed({ ...env, NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL: "https://isolated-test.supabase.co" }), true);
  assert.equal(previewEnvironmentAllowed({ ...env, NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL: "https://isolated-test.supabase.co", MARKETPLACE_PREVIEW_ISOLATED: undefined }), false);
  assert.equal(previewEnvironmentAllowed({ VERCEL_ENV: "production" }), true);
});
