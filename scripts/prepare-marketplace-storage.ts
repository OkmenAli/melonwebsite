import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "../lib/marketplace/supabase/config";
import { marketplaceBuckets } from "../lib/marketplace/storage";

async function main() {
  const [, , envFile, mode, approvedHost] = process.argv;
  if (!envFile || !["check", "apply"].includes(mode)) throw new Error("Usage: tsx scripts/prepare-marketplace-storage.ts <ignored-env-file> check|apply <approved-project-host>");
  loadEnvFile(envFile);
  const { url } = getMarketplaceSupabaseConfig();
  const secret = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  if (approvedHost !== new URL(url).host || !secret?.startsWith("sb_secret_")) throw new Error("Exact approved project host and server secret required.");
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.storage.listBuckets();
  if (error) throw new Error("Cannot inspect storage buckets.");
  for (const bucket of marketplaceBuckets) {
    const existing = data.find((b) => b.id === bucket.id);
    if (existing) {
      if (existing.public !== bucket.public || Number(existing.file_size_limit) !== bucket.fileSizeLimit ||
        JSON.stringify([...(existing.allowed_mime_types ?? [])].sort()) !== JSON.stringify([...bucket.allowedMimeTypes].sort())) {
        throw new Error(`Bucket configuration conflict: ${bucket.id}. No existing bucket is changed automatically.`);
      }
      console.log(`Verified: ${bucket.id}`);
    } else if (mode === "apply") {
      const { error } = await client.storage.createBucket(bucket.id, { public: bucket.public, fileSizeLimit: bucket.fileSizeLimit, allowedMimeTypes: [...bucket.allowedMimeTypes] });
      if (error) throw new Error(`Bucket creation failed: ${bucket.id}`);
      console.log(`Created: ${bucket.id}`);
    } else {
      console.log(`Missing: ${bucket.id}`);
      process.exitCode = 1;
    }
  }
}
main().catch(() => { console.error("Storage preparation failed; check approved target, credentials and bucket configuration. No credentials logged."); process.exitCode = 1; });
