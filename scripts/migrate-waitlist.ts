import { loadEnvFile } from "node:process";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { get, list } from "@vercel/blob";
import { createClient } from "@supabase/supabase-js";
import { getMarketplaceSupabaseConfig } from "../lib/marketplace/supabase/config";
import { supabaseStore } from "../lib/waitlist/storage/supabase";
import { Conflict, digest, prefix } from "../lib/waitlist/core";
import type { Registration } from "../lib/waitlist/model";

type Entry = { path: string; etag: string; uploadedAt: string; sha256: string; value: unknown };
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
async function inventory() {
  const rows = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    rows.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return rows.sort((a, b) => a.pathname.localeCompare(b.pathname));
}
async function main() {
  const [, , envFile, mode, name, approvedHost] = process.argv;
  if (!envFile || !["snapshot", "stage", "import", "verify"].includes(mode) || !/^[a-zA-Z0-9_-]+$/.test(name ?? "")) throw new Error("Usage: tsx scripts/migrate-waitlist.ts <ignored-env-file> snapshot|stage|import|verify <snapshot-name> [approved-project-host]");
  loadEnvFile(envFile);
  const dir = resolve(".migration-private", name);
  if (mode === "snapshot") {
    const before = await inventory();
    // Unknown objects must be classified explicitly; never silently omit files.
    if (before.some((b) => !/^marketplace-waitlist\/v1\/(registrations|rate|challenges|sessions)\/.+\.json$/.test(b.pathname))) throw new Error("Unexpected Blob objects; review and extend the approved migration plan.");
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const entries: Entry[] = [];
    for (const [index, blob] of before.entries()) {
      const r = await get(blob.pathname, { access: "private", useCache: false });
      if (!r || r.statusCode !== 200) throw new Error("Blob snapshot read failed.");
      const bytes = Buffer.from(await new Response(r.stream).arrayBuffer());
      await writeFile(join(dir, `${index}.json`), bytes, { flag: "wx", mode: 0o600 });
      entries.push({ path: blob.pathname, etag: r.blob.etag, uploadedAt: blob.uploadedAt.toISOString(), sha256: sha(bytes), value: JSON.parse(bytes.toString("utf8")) });
    }
    const after = await inventory();
    if (!isDeepStrictEqual(before, after)) throw new Error("Blob changed during snapshot. Freeze writes and use a fresh snapshot name.");
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), entries: entries.map((entry) => ({ path: entry.path, etag: entry.etag, uploadedAt: entry.uploadedAt, sha256: entry.sha256 })) }), { flag: "wx", mode: 0o600 });
    console.log(`Verified local snapshot: ${entries.length} objects. Contains private data; do not commit or share.`);
    return;
  }
  const { url } = getMarketplaceSupabaseConfig();
  if (approvedHost !== new URL(url).host || !process.env.MARKETPLACE_SUPABASE_SECRET_KEY?.startsWith("sb_secret_")) throw new Error("Approved target host and server secret required.");
  if (mode === "import" && process.env.WAITLIST_MIGRATION_WRITES_FROZEN !== "true") throw new Error("Confirm all deployments are frozen before import.");
  if (mode === "stage" && process.env.WAITLIST_STORAGE === "supabase") throw new Error("Staging requires Blob to remain the active backend.");
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as { entries: Omit<Entry, "value">[] };
  async function verifySource() {
    const current = await inventory();
    const saved = manifest.entries.filter((e) => e.path.startsWith(`${prefix}registrations/`));
    const registrations = current.filter((e) => e.pathname.startsWith(`${prefix}registrations/`));
    if (saved.length !== registrations.length) throw new Error("Source registration count changed; take a new snapshot.");
    for (const entry of saved) {
      const r = await get(entry.path, { access: "private", useCache: false });
      if (!r || r.statusCode !== 200 || sha(Buffer.from(await new Response(r.stream).arrayBuffer())) !== entry.sha256) throw new Error("Source registration changed; take a new snapshot.");
    }
  }
  await verifySource();
  const client = createClient(url, process.env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const store = supabaseStore(client);
  const expected = new Set<string>();
  for (const [index, entry] of manifest.entries.entries()) {
    const bytes = await readFile(join(dir, `${index}.json`));
    if (sha(bytes) !== entry.sha256) throw new Error("Snapshot checksum mismatch.");
    const value = JSON.parse(bytes.toString("utf8"));
    if (!entry.path.startsWith(`${prefix}registrations/`)) continue;
    const record = value as Registration;
    if (!process.env.WAITLIST_DATA_SECRET || entry.path !== `${prefix}registrations/${digest(process.env.WAITLIST_DATA_SECRET, `${record.role}:${record.email}`)}.json`) throw new Error("Registration identity mismatch; preserve the original data secret.");
    expected.add(entry.path);
    const current = await store.read(entry.path);
    if (current && !isDeepStrictEqual(current.value, value)) throw new Error("Destination differs; no registration has been overwritten. Reconcile manually.");
    if (!current && (mode === "import" || mode === "stage")) {
      try { await store.write(entry.path, value); } catch (error) { if (!(error instanceof Conflict)) throw error; }
    }
    const verified = await store.read(entry.path);
    if (!verified || !isDeepStrictEqual(verified.value, value)) throw new Error("Destination verification failed.");
  }
  let count = 0;
  for await (const path of store.paths(`${prefix}registrations/`)) {
    if (!expected.has(path)) throw new Error("Unexpected destination registration; do not delete it. Reconcile before cutover.");
    count++;
  }
  if (count !== expected.size) throw new Error("Registration count mismatch.");
  await verifySource();
  console.log(`PASS: ${count} registrations verified field-for-field, including consent and unsubscribe status. Transient state retained in snapshot only.`);
  if (mode === "stage") console.log("STAGED COPY ONLY: live Blob writes remain enabled. Repeat final synchronization under a verified write freeze before cutover.");
}
main().catch(() => { console.error("Migration stopped safely. Check frozen writes, snapshot integrity, target configuration and destination conflicts. No source objects deleted or destination records overwritten."); process.exitCode = 1; });
