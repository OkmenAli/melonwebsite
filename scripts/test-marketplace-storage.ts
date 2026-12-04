import { loadEnvFile } from "node:process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "../lib/marketplace/supabase/config";
import { marketplaceBuckets } from "../lib/marketplace/storage";

async function main() {
  loadEnvFile(process.argv[2]);
  const { url, publishableKey } = getMarketplaceSupabaseConfig();
  assert.equal(new URL(url).host, process.argv[3], "Approved project required");
  const secret = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  assert.ok(secret && secret.startsWith("sb_secret_"));
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, secret, options);
  const anonymous = createClient(url, publishableKey, options);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1sAAAAASUVORK5CYII=", "base64");
  for (const bucket of marketplaceBuckets) {
    const { data, error } = await admin.storage.getBucket(bucket.id);
    assert.equal(error, null);
    assert.ok(data);
    assert.equal(data.public, bucket.public);
    assert.equal(Number(data.file_size_limit), bucket.fileSizeLimit);
    assert.deepEqual([...(data.allowed_mime_types ?? [])].sort(), [...bucket.allowedMimeTypes].sort());
    const path = `security-checks/unauthorized-${randomUUID()}.png`;
    const denied = await anonymous.storage.from(bucket.id).upload(path, png, { contentType: "image/png", upsert: false });
    assert.ok(denied.error, "Anonymous upload unexpectedly succeeded; inspect retained probe, do not delete existing data");
    assert.match(denied.error.message, /row.level security|unauthorized|not authorized|permission/i);
    console.log(`PASS: ${bucket.id} configuration and anonymous upload rejection`);
  }
  console.log("No test objects were created. Private-object reads and authenticated-user policies require further hosted verification.");
}
main().catch(() => { console.error("Storage security check failed; inspect settings without exposing keys."); process.exitCode = 1; });
