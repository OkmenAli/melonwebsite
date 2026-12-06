import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { Client } = require(process.argv[2]);
const env = parseEnv(await readFile('.env.migration.local', 'utf8'));
assert.equal(new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, 'numdnllmjjklhmuajynq.supabase.co');
const connection = new URL(env.MARKETPLACE_DATABASE_URL);
assert.ok(connection.hostname === 'db.numdnllmjjklhmuajynq.supabase.co' || decodeURIComponent(connection.username) === 'postgres.numdnllmjjklhmuajynq');
const accounts = JSON.parse(await readFile('.migration-private/marketplace-release-testing/auth-accounts.json', 'utf8'));
for (const key of [...connection.searchParams.keys()]) if (key.startsWith('ssl')) connection.searchParams.delete(key);
const cert = await fetch('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt');
assert.ok(cert.ok);
const db = new Client({ connectionString: connection.toString(), ssl: { ca: await cert.text(), rejectUnauthorized: true } });
try {
  await db.connect();
  for (const account of accounts) {
    const result = await db.query("select payload->>'action' as action, created_at from auth.audit_log_entries where payload->>'actor_id' = $1 order by created_at desc limit 15", [account.id]);
    console.log(JSON.stringify({ test: account.label, events: result.rows }));
  }
} catch (error) {
  console.error('Authentication audit unavailable:', error.code || 'unknown');
  process.exitCode = 1;
} finally { await db.end(); }
