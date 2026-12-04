import { loadEnvFile } from "node:process";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

// The PostgreSQL driver is installed in an operator-only temporary directory.
const [envFile, driverPath, mode, approvedRef] = process.argv.slice(2);
let client;
try {
  if (!envFile || !driverPath || !["check", "apply"].includes(mode)) throw new Error("Invalid arguments");
  loadEnvFile(envFile);
  const api = new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL);
  const db = new URL(process.env.MARKETPLACE_DATABASE_URL);
  if (api.hostname !== `${approvedRef}.supabase.co` || !["postgres:", "postgresql:"].includes(db.protocol) ||
    !(db.hostname === `db.${api.hostname}` || (db.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(db.username) === `postgres.${approvedRef}`))) throw new Error("Target mismatch");
  // Never allow connection-string options to disable certificate verification.
  db.search = "";
  const { default: pg } = await import(pathToFileURL(driverPath).href);
  const certResponse = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt", { signal: AbortSignal.timeout(15000) });
  const ca = await certResponse.text();
  if (!certResponse.ok || !ca.includes("-----BEGIN CERTIFICATE-----")) throw new Error("Official CA unavailable");
  client = new pg.Client({ connectionString: db.toString(), ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
  await client.connect();
  const result = await client.query("select exists(select 1 from pg_namespace where nspname='storage') as storage_schema, to_regclass('public.marketplace_waitlist_registrations') is not null as waitlist_table, (select count(*)::int from storage.buckets) as buckets");
  console.log("Verified TLS database connection:", JSON.stringify(result.rows[0]));
  if (!result.rows[0].storage_schema) throw new Error("Unexpected database");
  if (mode === "apply") {
    await client.query("select pg_advisory_lock(612040001)");
    await client.query("create schema if not exists marketplace_migration_audit; revoke all on schema marketplace_migration_audit from public,anon,authenticated; create table if not exists marketplace_migration_audit.applied(version text primary key, sha256 text not null, applied_at timestamptz not null default now()); revoke all on marketplace_migration_audit.applied from public,anon,authenticated");
    for (const version of ["202612040001_waitlist", "202612040002_storage_guard"]) {
      const sql = await readFile(new URL(`../supabase/migrations/${version}.sql`, import.meta.url), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previous = await client.query("select sha256 from marketplace_migration_audit.applied where version=$1", [version]);
      if (previous.rowCount) {
        if (previous.rows[0].sha256 !== checksum) throw new Error("Migration checksum conflict");
        console.log(`Already applied and checksum verified: ${version}`);
        continue;
      }
      await client.query("begin");
      try {
        await client.query(sql.replace(/^begin;\s*$/m, "").replace(/^commit;\s*$/m, ""));
        await client.query("insert into marketplace_migration_audit.applied(version,sha256) values($1,$2)", [version, checksum]);
        await client.query("commit");
        console.log(`Applied: ${version}`);
      } catch (error) { await client.query("rollback"); throw error; }
    }
    await client.query("notify pgrst, 'reload schema'");
  }
} catch (error) {
  // Raw PostgreSQL errors can include connection information or SQL data.
  console.error("Database operation stopped safely. Error code:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "CONFIGURATION_OR_VERIFICATION_FAILED");
  process.exitCode = 1;
} finally { if (client) await client.end(); }
