import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createDecipheriv, createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [envFile, driver, name] = process.argv.slice(2);
let source, local, started = false, stage = "configuration";
const bin = resolve(".migration-private/postgres-tools/pgsql/bin");
const folder = resolve(".migration-private", name || "invalid");
const cluster = `${folder}/restore-drill-${Date.now()}`;
try {
  assert.match(name ?? "", /^[a-z0-9-]+$/);
  loadEnvFile(envFile);
  const manifest = JSON.parse(await readFile(`${folder}/manifest.json`, "utf8"));
  assert.equal(manifest.project, "numdnllmjjklhmuajynq");
  const url = new URL(process.env.MARKETPLACE_DATABASE_URL);
  assert.ok(url.hostname === `db.${manifest.project}.supabase.co` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${manifest.project}`));
  url.search = "";
  const { default: pg } = await import(pathToFileURL(driver).href);
  source = new pg.Client({ connectionString: url.toString(), ssl: { ca: await readFile(`${folder}/database-ca.crt`, "utf8"), rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await source.connect();
  const roles = (await source.query("select rolname from pg_roles where not starts_with(rolname,'pg_')")).rows;
  const extensions = (await source.query("select e.extname,n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname in ('pgcrypto','uuid-ossp','pg_trgm','citext','btree_gist')")).rows;
  await source.end(); source = null;
  const unprotect = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  const key = Buffer.from(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", unprotect], { input: await readFile(`${folder}/key.dpapi`, "utf8"), encoding: "utf8", windowsHide: true }).trim(), "base64");
  const saved = JSON.parse(await readFile(`${folder}/database.aes.json`, "utf8"));
  const decrypt = createDecipheriv("aes-256-gcm", key, Buffer.from(saved.iv, "base64"));
  decrypt.setAuthTag(Buffer.from(saved.tag, "base64"));
  const archive = Buffer.concat([decrypt.update(Buffer.from(saved.ciphertext, "base64")), decrypt.final()]);
  assert.equal(createHash("sha256").update(archive).digest("hex"), manifest.archiveSha256);
  const password = randomBytes(32).toString("hex");
  stage = "initialize-local-database";
  await mkdir(cluster);
  const passwordFile = `${folder}/local-drill-password-${Date.now()}.tmp`;
  await writeFile(passwordFile, password + "\n", { flag: "wx" });
  execFileSync(`${bin}/initdb.exe`, ["-D", cluster, "-U", "backup_verifier", "--auth=scram-sha-256", `--pwfile=${passwordFile}`, "--encoding=UTF8", "--locale=C"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  execFileSync(`${bin}/pg_ctl.exe`, ["-D", cluster, "-l", `${folder}/restore-server.log`, "-o", "-h 127.0.0.1 -p 55439", "-w", "start"], { stdio: "ignore", windowsHide: true, timeout: 90000 });
  started = true;
  stage = "connect-local-database";
  local = new pg.Client({ host: "127.0.0.1", port: 55439, user: "backup_verifier", password, database: "postgres" });
  await local.connect();
  await local.query("set timezone='UTC'");
  stage = "prepare-local-roles-and-extensions";
  const quote = value => `"${value.replaceAll('"', '""')}"`;
  for (const { rolname } of roles) if (rolname !== "backup_verifier") await local.query(`create role ${quote(rolname)} nologin`);
  for (const { extname, nspname } of extensions) {
    await local.query(`create schema if not exists ${quote(nspname)}`);
    await local.query(`create extension if not exists ${quote(extname)} with schema ${quote(nspname)}`);
  }
  try {
    stage = "restore-archive";
    execFileSync(`${bin}/pg_restore.exe`, ["--exit-on-error", "--clean", "--if-exists", "--no-owner", "--no-privileges", "--dbname=postgres"], { input: archive, env: { ...process.env, PGHOST: "127.0.0.1", PGPORT: "55439", PGUSER: "backup_verifier", PGPASSWORD: password, PGSSLMODE: "disable" }, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  } catch (error) {
    // Detailed restore diagnostics may contain records; retain only in the ACL-restricted folder.
    await writeFile(`${folder}/restore-error.private.log`, error.stderr || "Restore error");
    throw Error("RESTORE_FAILED");
  }
  for (const [name, count] of Object.entries(manifest.counts)) {
    stage = "verify-restored-records";
    const [schema, table] = name.split(".");
    const rows = (await local.query(`select to_jsonb(t) as row from ${quote(schema)}.${quote(table)} t order by to_jsonb(t)::text`)).rows.map(r => r.row);
    assert.equal(rows.length, count);
    assert.equal(createHash("sha256").update(JSON.stringify(rows)).digest("hex"), manifest.tableHashes[name]);
  }
  manifest.restoreDrillCompleted = true;
  manifest.restoreVerifiedAt = new Date().toISOString();
  manifest.restoredTableHashesMatched = true;
  await writeFile(`${folder}/manifest.json`, JSON.stringify(manifest, null, 2));
  console.log(`PASS: restored ${Object.keys(manifest.counts).length} tables to loopback-only temporary PostgreSQL; every count and row checksum matched. Production was read-only.`);
} catch (error) {
  if (error.stderr) await writeFile(`${folder}/drill-tool-error.private.log`, error.stderr);
  console.error("Backup restore drill failed at", stage, "; no hosted writes performed. Code:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "CHECK_FAILED");
  process.exitCode = 1;
} finally {
  if (source) await source.end();
  if (local) await local.end();
  if (started) {
    try { execFileSync(`${bin}/pg_ctl.exe`, ["-D", cluster, "-m", "fast", "-w", "stop"], { stdio: "ignore", windowsHide: true, timeout: 90000 }); }
    catch { console.error("Temporary database shutdown needs checking."); process.exitCode = 1; }
  }
}
