import { loadEnvFile } from "node:process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const [envFile, driver, name] = process.argv.slice(2);
let db;
try {
  if (!/^[a-z0-9-]+$/.test(name ?? "")) throw new Error();
  loadEnvFile(envFile);
  const api = new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL);
  const url = new URL(process.env.MARKETPLACE_DATABASE_URL);
  const ref = "numdnllmjjklhmuajynq";
  if (api.hostname !== `${ref}.supabase.co` || !(url.hostname === `db.${api.hostname}` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${ref}`))) throw new Error();
  url.search = "";
  const { default: pg } = await import(pathToFileURL(driver).href);
  const response = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
  if (!response.ok) throw new Error();
  db = new pg.Client({ connectionString: url.toString(), ssl: { ca: await response.text(), rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await db.connect();
  await db.query("begin isolation level repeatable read read only");
  const tables = (await db.query("select tablename from pg_tables where schemaname='public' and starts_with(tablename,'marketplace_') order by tablename")).rows;
  const data = {};
  for (const { tablename } of tables) {
    if (!/^marketplace_[a-z0-9_]+$/.test(tablename)) throw new Error();
    data[tablename] = (await db.query(`select to_jsonb(t) as row from public.${tablename} t order by to_jsonb(t)::text`)).rows.map(r => r.row);
  }
  const metadata = {};
  for (const [key, sql] of Object.entries({
    buckets: "select * from storage.buckets order by id",
    objects: "select * from storage.objects order by id",
    migrations: "select * from marketplace_migration_audit.applied order by version",
    policies: "select * from pg_policies where schemaname in ('public','storage')",
    functions: "select pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (starts_with(p.proname,'marketplace_') or starts_with(p.proname,'waitlist_'))",
  })) metadata[key] = (await db.query(sql)).rows;
  await db.query("commit");
  const plaintext = Buffer.from(JSON.stringify({ project: ref, createdAt: new Date().toISOString(), data, metadata }));
  const key = randomBytes(32), iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const protect = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  const sealed = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", protect], { input: key.toString("base64"), encoding: "utf8", windowsHide: true }).trim();
  const folder = `.migration-private/${name}`;
  await mkdir(folder, { recursive: false, mode: 0o700 });
  const envelope = JSON.stringify({ iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64") });
  await writeFile(`${folder}/database.aes.json`, envelope, { flag: "wx", mode: 0o600 });
  await writeFile(`${folder}/key.dpapi`, sealed, { flag: "wx", mode: 0o600 });
  const saved = JSON.parse(await readFile(`${folder}/database.aes.json`, "utf8"));
  const unprotect = protect.replace("::Protect(", "::Unprotect(");
  const restoredKey = Buffer.from(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", unprotect], { input: sealed, encoding: "utf8", windowsHide: true }).trim(), "base64");
  const decipher = createDecipheriv("aes-256-gcm", restoredKey, Buffer.from(saved.iv, "base64"));
  decipher.setAuthTag(Buffer.from(saved.tag, "base64"));
  const restored = Buffer.concat([decipher.update(Buffer.from(saved.ciphertext, "base64")), decipher.final()]);
  if (!restored.equals(plaintext)) throw new Error();
  const manifest = { project: ref, counts: Object.fromEntries(Object.entries(data).map(([k,v]) => [k,v.length])), sha256: createHash("sha256").update(plaintext).digest("hex"), encrypted: true, verifiedDecryption: true };
  await writeFile(`${folder}/backup-summary.json`, JSON.stringify(manifest, null, 2), { flag: "wx", mode: 0o600 });
  console.log("PASS: encrypted marketplace-table backup verified; key protected by this Windows user's DPAPI. Tables:", tables.length);
  console.log("This is an application-table backup, not a full PostgreSQL/Auth/Storage-file backup. Blob snapshot remains separate.");
} catch {
  console.error("Marketplace backup stopped safely; credentials and row data omitted.");
  process.exitCode = 1;
} finally {
  if (db) { await db.query("rollback").catch(() => {}); await db.end(); }
}
