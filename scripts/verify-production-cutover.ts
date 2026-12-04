import { loadEnvFile } from "node:process";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { get, list } from "@vercel/blob";
import { getMarketplaceSupabaseConfig } from "../lib/marketplace/supabase/config";
import { supabaseStore } from "../lib/waitlist/storage/supabase";
import { prefix } from "../lib/waitlist/core";
import type { Registration } from "../lib/waitlist/model";
async function main() {
  loadEnvFile(process.argv[2]);
  const { url } = getMarketplaceSupabaseConfig();
  assert.equal(new URL(url).host, process.argv[3]);
  const key = process.env.MARKETPLACE_SUPABASE_SECRET_KEY;
  assert.ok(key && key.startsWith("sb_secret_"));
  const store = supabaseStore(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
  const root = ".migration-private/cutover-final-20261204-01";
  const manifest = JSON.parse(await readFile(`${root}/manifest.json`, "utf8"));
  let originalCount = 0;
  for (const [index, entry] of manifest.entries.entries()) {
    const bytes = await readFile(`${root}/${index}.json`);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256);
    const blob = await get(entry.path, { access: "private", useCache: false });
    assert.ok(blob && blob.statusCode === 200);
    const source = Buffer.from(await new Response(blob.stream).arrayBuffer());
    assert.equal(createHash("sha256").update(source).digest("hex"), entry.sha256);
    if (entry.path.startsWith(`${prefix}registrations/`)) {
      const migrated = await store.read(entry.path);
      assert.ok(migrated);
      assert.deepEqual(migrated.value, JSON.parse(bytes.toString("utf8")));
      originalCount++;
    }
  }
  const records: Registration[] = [];
  for await (const path of store.paths(`${prefix}registrations/`)) {
    const row = await store.read<Registration>(path);
    if (row) records.push(row.value);
  }
  let tests = 0;
  for (const name of await readdir(".migration-private")) {
    if (!/^cutover-live-\d+\.json$/.test(name)) continue;
    const result = JSON.parse(await readFile(`.migration-private/${name}`, "utf8"));
    const matched = records.filter((r) => result.emails.includes(r.email));
    assert.equal(matched.length, result.testRegistrations);
    assert.ok(matched.every((r) => r.unsubscribedAt));
    tests += matched.length;
  }
  let sourceCount = 0, cursor: string | undefined;
  do { const page = await list({ cursor, limit: 1000 }); sourceCount += page.blobs.length; cursor = page.hasMore ? page.cursor : undefined; } while (cursor);
  assert.equal(sourceCount, manifest.entries.length);
  console.log(JSON.stringify({ backupChecksums: "verified", blobObjectsUnchanged: sourceCount, originalRegistrationsPreserved: originalCount, supabaseRegistrations: records.length, unsubscribedAuditTests: tests, otherNewRegistrations: records.length - originalCount - tests }));
}
main().catch(() => { console.error("Cutover verification failed; no customer data or credentials printed."); process.exitCode = 1; });
