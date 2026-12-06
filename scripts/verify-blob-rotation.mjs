import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createHash } from "node:crypto";
import { list, get } from "@vercel/blob";
try {
  const localPath = ".env.migration.local";
  const local = parseEnv(await readFile(localPath, "utf8"));
  const pulled = parseEnv(await readFile(".migration-private/security-rotation/vercel-production.env", "utf8"));
  const oldToken = local.BLOB_READ_WRITE_TOKEN, newToken = pulled.BLOB_READ_WRITE_TOKEN;
  if (!newToken?.startsWith("vercel_blob_rw_") || newToken === oldToken) throw new Error("NEW_TOKEN_UNAVAILABLE");
  let rejected = false;
  try { await list({ token: oldToken, limit: 1 }); }
  catch (error) {
    // A network failure is not evidence of revoked access.
    rejected = /access|unauthorized|forbidden|invalid.token|token.*invalid/i.test(`${error.name} ${error.message}`);
  }
  if (!rejected) throw new Error("OLD_TOKEN_REVOCATION_NOT_CONFIRMED");
  const manifest = JSON.parse(await readFile(".migration-private/security-pre-rotation-20261205/manifest.json", "utf8"));
  let cursor;
  const objects = [];
  do {
    const page = await list({ token: newToken, cursor, limit: 1000 });
    objects.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  if (objects.length !== manifest.entries.length) throw new Error("OBJECT_COUNT_CHANGED");
  for (const entry of manifest.entries) {
    if (!objects.some(b => b.pathname === entry.path)) throw new Error("OBJECT_MISSING");
    const result = await get(entry.path, { token: newToken, access: "private", useCache: false });
    if (result?.statusCode !== 200) throw new Error("READ_FAILED");
    const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256) throw new Error("CHECKSUM_CHANGED");
  }
  const next = { ...local, BLOB_READ_WRITE_TOKEN: newToken };
  await writeFile(localPath, Object.entries(next).map(([k,v]) => `${k}=${JSON.stringify(v)}`).join("\n")+"\n", { mode: 0o600 });
  const verified = parseEnv(await readFile(localPath, "utf8"));
  for (const [key,value] of Object.entries(local)) if (key !== "BLOB_READ_WRITE_TOKEN" && verified[key] !== value) throw new Error("UNRELATED_ENV_CHANGED");
  const candidatePath = ".migration-private/security-rotation/candidate.env";
  const candidate = parseEnv(await readFile(candidatePath, "utf8"));
  candidate.BLOB_READ_WRITE_TOKEN = newToken;
  await writeFile(candidatePath, Object.entries(candidate).map(([k,v]) => `${k}=${JSON.stringify(v)}`).join("\n")+"\n", { mode: 0o600 });
  await writeFile(".migration-private/security-rotation/blob-verification.json", JSON.stringify({ verifiedAt: new Date().toISOString(), oldTokenRejected: true, newTokenVerified: true, objects: objects.length, allChecksumsMatch: true, otherEnvironmentValuesPreserved: true }, null, 2), { mode: 0o600 });
  console.log(`PASS: old Blob token rejected, replacement reads all ${objects.length} unchanged objects, checksums match backup. Only the Blob token was replaced in .env.migration.local; Supabase values preserved.`);
} catch (error) {
  const safe = ["NEW_TOKEN_UNAVAILABLE", "OLD_TOKEN_REVOCATION_NOT_CONFIRMED", "OBJECT_COUNT_CHANGED", "OBJECT_MISSING", "READ_FAILED", "CHECKSUM_CHANGED", "UNRELATED_ENV_CHANGED"];
  console.error("Blob rotation verification stopped:", safe.includes(error.message) ? error.message : "PROVIDER_OR_FILE_CHECK_FAILED");
  process.exitCode = 1;
}
