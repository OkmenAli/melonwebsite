import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const [envFile, driver, name] = process.argv.slice(2);
const ref = "numdnllmjjklhmuajynq";
const schemas = ["public", "auth", "storage", "marketplace_migration_audit"];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
let db;
try {
  assert.match(name ?? "", /^[a-z0-9-]+$/);
  loadEnvFile(envFile);
  const api = new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL);
  const connection = new URL(process.env.MARKETPLACE_DATABASE_URL);
  assert.equal(api.hostname, `${ref}.supabase.co`);
  assert.ok(connection.hostname === `db.${api.hostname}` || (connection.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(connection.username) === `postgres.${ref}`));
  connection.search = "";
  const folder = resolve(".migration-private", name);
  await mkdir(folder, { recursive: false });
  const account = execFileSync("whoami.exe", { encoding: "utf8", windowsHide: true }).trim();
  execFileSync("icacls.exe", [folder, "/inheritance:r", "/grant:r", `${account}:(OI)(CI)F`], { stdio: "pipe", windowsHide: true });
  const cert = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
  assert.ok(cert.ok);
  const ca = await cert.text();
  await writeFile(`${folder}/database-ca.crt`, ca, { flag: "wx" });
  const { default: pg } = await import(pathToFileURL(driver).href);
  db = new pg.Client({ connectionString: connection.toString(), ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await db.connect();
  await db.query("begin isolation level repeatable read read only");
  const snapshot = (await db.query("select pg_export_snapshot() as id")).rows[0].id;
  const tables = (await db.query("select schemaname,tablename from pg_tables where schemaname=any($1) order by schemaname,tablename", [schemas])).rows;
  const counts = {};
  const tableHashes = {};
  const quote = name => `"${name.replaceAll('"', '""')}"`;
  for (const { schemaname, tablename } of tables) {
    const rows = (await db.query(`select to_jsonb(t) as row from ${quote(schemaname)}.${quote(tablename)} t order by to_jsonb(t)::text`)).rows.map(r => r.row);
    counts[`${schemaname}.${tablename}`] = rows.length;
    tableHashes[`${schemaname}.${tablename}`] = digest(JSON.stringify(rows));
  }
  const objects = (await db.query('select id,bucket_id,name from storage.objects order by id')).rows;
  const storage = createClient(api.origin, process.env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
  const bin = resolve(".migration-private/postgres-tools/pgsql/bin");
  const pgEnv = { ...process.env, PGHOST: connection.hostname, PGPORT: connection.port || "5432", PGUSER: decodeURIComponent(connection.username), PGPASSWORD: decodeURIComponent(connection.password), PGDATABASE: connection.pathname.slice(1), PGSSLMODE: "verify-full", PGSSLROOTCERT: `${folder}/database-ca.crt`, PGCONNECT_TIMEOUT: "15" };
  const archive = execFileSync(`${bin}/pg_dump.exe`, ["--format=custom", "--no-password", `--snapshot=${snapshot}`, ...schemas.flatMap(s => ["--schema", s])], { env: pgEnv, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  await db.query("commit");
  const protect = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  const key = randomBytes(32), iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(archive), cipher.final()]);
  const sealed = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", protect], { input: key.toString("base64"), encoding: "utf8", windowsHide: true }).trim();
  await writeFile(`${folder}/database.aes.json`, JSON.stringify({ iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: encrypted.toString("base64") }), { flag: "wx" });
  await writeFile(`${folder}/key.dpapi`, sealed, { flag: "wx" });
  const saved = JSON.parse(await readFile(`${folder}/database.aes.json`, "utf8"));
  const recoveredKey = Buffer.from(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", protect.replace("::Protect(", "::Unprotect(")], { input: await readFile(`${folder}/key.dpapi`, "utf8"), encoding: "utf8", windowsHide: true }).trim(), "base64");
  const files = [];
  for (const object of objects) {
    const download = await storage.from(object.bucket_id).download(object.name);
    assert.equal(download.error, null);
    const bytes = Buffer.from(await download.data.arrayBuffer());
    const fileIv = randomBytes(12), encrypt = createCipheriv('aes-256-gcm', key, fileIv);
    const ciphertext = Buffer.concat([encrypt.update(bytes), encrypt.final()]);
    const filename = `object-${object.id}.aes.json`;
    await writeFile(`${folder}/${filename}`, JSON.stringify({ iv: fileIv.toString('base64'), tag: encrypt.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') }), { flag: 'wx' });
    const savedFile = JSON.parse(await readFile(`${folder}/${filename}`, 'utf8'));
    const decrypt = createDecipheriv('aes-256-gcm', recoveredKey, Buffer.from(savedFile.iv, 'base64'));
    decrypt.setAuthTag(Buffer.from(savedFile.tag, 'base64'));
    assert.equal(digest(Buffer.concat([decrypt.update(Buffer.from(savedFile.ciphertext, 'base64')), decrypt.final()])), digest(bytes));
    const checked = await storage.from(object.bucket_id).download(object.name);
    assert.equal(checked.error, null);
    assert.equal(digest(Buffer.from(await checked.data.arrayBuffer())), digest(bytes));
    files.push({ ...object, filename, bytes: bytes.length, sha256: digest(bytes), verifiedDecryption: true });
  }
  const decipher = createDecipheriv("aes-256-gcm", recoveredKey, Buffer.from(saved.iv, "base64"));
  decipher.setAuthTag(Buffer.from(saved.tag, "base64"));
  const restored = Buffer.concat([decipher.update(Buffer.from(saved.ciphertext, "base64")), decipher.final()]);
  assert.equal(digest(restored), digest(archive));
  const toc = execFileSync(`${bin}/pg_restore.exe`, ["--list"], { input: restored, stdio: ["pipe", "pipe", "pipe"], encoding: "utf8", maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  for (const { schemaname, tablename } of tables) assert.ok(toc.includes(`TABLE DATA ${schemaname} ${tablename} `));
  // Decode the complete archive, not merely its header/table of contents.
  execFileSync(`${bin}/pg_restore.exe`, ["--file=-", "--no-owner", "--no-privileges"], { input: restored, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const currentObjects = (await db.query('select to_jsonb(t) as row from storage.objects t order by to_jsonb(t)::text')).rows.map(r => r.row);
  assert.equal(digest(JSON.stringify(currentObjects)), tableHashes['storage.objects'], 'Storage changed during backup; repeat backup');
  const manifest = { project: ref, createdAt: new Date().toISOString(), schemas, counts, tableHashes, archiveSha256: digest(archive), encrypted: true, verifiedDecryption: true, completeArchiveDecoded: true, allTableDataEntriesPresent: true, storageObjects: objects.length, files, storageFileBackup: "All object bytes encrypted and verified; metadata included", restoreDrillCompleted: false, authConfigurationBackup: "Requires dashboard/management export; not contained in PostgreSQL dump", globalRolesBackup: false };
  await writeFile(`${folder}/manifest.json`, JSON.stringify(manifest, null, 2), { flag: "wx" });
  console.log(JSON.stringify({ backup: name, tables: tables.length, authUsers: counts["auth.users"], storageObjects: objects.length, registrations: counts["public.marketplace_waitlist_registrations"], encryptionVerified: true, archiveDecoded: true, restoreDrillCompleted: false }));
} catch (error) {
  console.error("Release backup stopped safely; no secrets or row data printed. Code:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "BACKUP_CHECK_FAILED");
  process.exitCode = 1;
} finally { if (db) { await db.query("rollback").catch(() => {}); await db.end(); } }
