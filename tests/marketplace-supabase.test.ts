import assert from "node:assert/strict";
import { test } from "node:test";
import { getMarketplaceSupabaseConfig, marketplaceCookieOptions } from "../lib/marketplace/supabase/config";
import { createMarketplaceBrowserClient } from "../lib/marketplace/supabase/browser";

test("Marketplace config is isolated, validated, and lazy", () => {
  const names = ["NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL", "NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"] as const;
  const previous = names.map((name) => process.env[name]);
  try {
    delete process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unrelated.invalid";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "unrelated";
    assert.throws(getMarketplaceSupabaseConfig, /Marketplace Supabase requires/);
    process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL = "https://marketplace-test.invalid/";
    process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_only";
    assert.deepEqual(getMarketplaceSupabaseConfig(), { url: "https://marketplace-test.invalid", publishableKey: "sb_publishable_test_only" });
    for (const key of ["sb_secret_test", "eyJlegacyToken", "service_role"]) {
      process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY = key;
      assert.throws(getMarketplaceSupabaseConfig, /requires a publishable key/);
    }
    process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_only";
    for (const url of ["not-a-url", "http://marketplace-test.invalid", "https://user:password@marketplace-test.invalid", "https://marketplace-test.invalid/path"]) {
      process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL = url;
      assert.throws(getMarketplaceSupabaseConfig, /valid HTTPS project URL/);
    }
    process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL = "https://marketplace-test.invalid";
    const client = createMarketplaceBrowserClient();
    assert.equal(typeof client.from, "function");
    assert.equal(typeof client.auth.getUser, "function");
    assert.equal(marketplaceCookieOptions.name, "melon-marketplace-auth");
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});
