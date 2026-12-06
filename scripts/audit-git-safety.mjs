import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { parseEnv } from "node:util";
const git = (...args) => execFileSync("git", args, { maxBuffer: 256 * 1024 * 1024 });
const needles = new Set();
for (const name of readdirSync(".")) {
  if (!name.startsWith(".env") || !statSync(name).isFile()) continue;
  if (name.includes("admin-password")) {
    const password = readFileSync(name, "utf8").trim();
    if (password.length >= 12) needles.add(password);
    continue;
  }
  for (const [key, value] of Object.entries(parseEnv(readFileSync(name, "utf8")))) {
    if (/^(BLOB_READ_WRITE_TOKEN|WAITLIST_(?:DATA|CHALLENGE|UNSUBSCRIBE|RATE)_SECRET|WAITLIST_ADMIN_PASSWORD_HASH|MARKETPLACE_SUPABASE_SECRET_KEY|MARKETPLACE_DATABASE_URL)$/.test(key) && value.length > 20 && !value.includes("[SENSITIVE]")) needles.add(value);
    if (key === "MARKETPLACE_DATABASE_URL") {
      try { const password = decodeURIComponent(new URL(value).password); if (password.length >= 12) needles.add(password); } catch {}
    }
  }
}
const privateRoot = ".migration-private";
// Include retired credentials so revocation does not hide an accidental Git leak.
for (const name of ["candidate.env", "retired-migration.env", "retired-admin-password.txt", "admin-password.txt"]) {
  const path = `${privateRoot}/security-rotation/${name}`;
  if (!existsSync(path)) continue;
  const contents = readFileSync(path, "utf8");
  const values = name.endsWith(".txt") ? [contents.trim()] : Object.entries(parseEnv(contents)).filter(([key]) => /SECRET|TOKEN|PASSWORD|DATABASE_URL/.test(key)).map(([, value]) => value);
  for (const value of values) if (value.length > 20 && !value.includes("[SENSITIVE]")) needles.add(value);
}
if (existsSync(privateRoot)) {
  for (const dir of readdirSync(privateRoot)) {
    const folder = `${privateRoot}/${dir}`;
    if (!statSync(folder).isDirectory() || !existsSync(`${folder}/manifest.json`)) continue;
    const manifest = JSON.parse(readFileSync(`${folder}/manifest.json`, "utf8"));
    if (!Array.isArray(manifest.entries)) continue;
    manifest.entries.forEach((entry, index) => {
      if (!entry.path.includes("/registrations/")) return;
      const record = JSON.parse(readFileSync(`${folder}/${index}.json`, "utf8"));
      for (const key of ["email", "businessName", "businessLink"]) if (record[key]?.length > 5 && !record[key].endsWith("@example.com")) needles.add(record[key]);
    });
  }
}
const patterns = [/sb_secret_[A-Za-z0-9_-]{20,}/, /vercel_blob_rw_[A-Za-z0-9_-]{20,}/, /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /postgres(?:ql)?:\/\/[^\s"'<>]+:[^\s"'<>]+@[^\s"'<>]+/];
let hits = 0;
function check(path, bytes, source) {
  if (/(^|\/)(?:\.env[^/]*|\.migration-private)(\/|$)/.test(path)) {
    console.error(`Forbidden tracked path (${source}): ${path}`); hits++;
  }
  const value = bytes.toString("utf8");
  if ([...needles].some((needle) => value.includes(needle)) || patterns.some((pattern) => pattern.test(value))) {
    console.error(`Sensitive content detected (${source}): ${path}`); hits++;
  }
}
const files = git("ls-files", "--cached", "--others", "--exclude-standard", "-z").toString().split("\0").filter(Boolean);
for (const path of files) if (existsSync(path) && statSync(path).isFile()) check(path, readFileSync(path), "worktree");
const staged = git("ls-files", "--stage", "-z").toString().split("\0").filter(Boolean);
for (const entry of staged) {
  const tab = entry.indexOf("\t");
  const [, oid, stage] = entry.slice(0, tab).split(" ");
  if (stage !== "0") throw new Error("Resolve merge conflicts before auditing");
  check(entry.slice(tab + 1), git("cat-file", "blob", oid), "index");
}
// Scan every reachable historical blob, not just the current checkout.
const objects = git("rev-list", "--objects", "--all").toString().trim().split("\n").map((line) => {
  const i = line.indexOf(" "); return { oid: i < 0 ? line : line.slice(0, i), path: i < 0 ? "" : line.slice(i + 1) };
});
const types = execFileSync("git", ["cat-file", "--batch-check=%(objectname) %(objecttype)"], { input: objects.map((o) => o.oid).join("\n") + "\n" }).toString().trim().split("\n");
let historyCount = 0;
for (let i = 0; i < types.length; i++) {
  if (!types[i].endsWith(" blob")) continue;
  check(objects[i].path, git("cat-file", "blob", objects[i].oid), "history"); historyCount++;
}
console.log(JSON.stringify({ gitEligibleFiles: files.length, stagedFilesScanned: staged.length, historicalBlobsScanned: historyCount, sensitiveFindings: hits, knownPrivateValuesUsedForComparison: needles.size }));
if (hits) process.exitCode = 1;
