import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
const folder = '.migration-private/marketplace-release-testing';
const base = 'https://melonwebsite-laq0wibk5-okmenalis-projects.vercel.app';
let stage = 'configuration', cookie = '', bypass;
const request = (path, cookies = '', body) => fetch(base + path, {
  method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(30000),
  headers: { Origin: base, Cookie: cookies, 'Content-Type': 'application/json', 'x-vercel-protection-bypass': bypass },
  body: body ? JSON.stringify(body) : undefined,
});
try {
  const env = parseEnv(await readFile('.env.migration.local', 'utf8'));
  assert.equal(new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, 'numdnllmjjklhmuajynq.supabase.co');
  bypass = (await readFile(`${folder}/bypass.txt`, 'utf8')).trim();
  const account = JSON.parse(await readFile(`${folder}/auth-accounts.json`, 'utf8')).find(a => a.label === 'b');
  assert.equal(account.email, 'support+marketplace-test-b@themelon.app');
  const admin = createClient(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL, env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const user = await admin.auth.admin.getUserById(account.id);
  assert.equal(user.data.user?.email, account.email);
  assert.ok(user.data.user.email_confirmed_at);
  stage = 'generate-test-recovery';
  const result = await admin.auth.admin.generateLink({ type: 'recovery', email: account.email, options: { redirectTo: `${base}/seller/confirm?next=reset` } });
  assert.equal(result.error, null);
  const path = `/seller/confirm?next=reset&type=recovery&token_hash=${encodeURIComponent(result.data.properties.hashed_token)}`;
  stage = 'first-use';
  const first = await request(path);
  assert.equal(new URL(first.headers.get('location')).pathname, '/seller/reset-password');
  cookie = first.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  assert.ok(cookie);
  assert.equal((await request('/api/seller/application', cookie)).status, 200);
  stage = 'replay';
  const replay = await request(path);
  assert.equal(new URL(replay.headers.get('location')).searchParams.get('verification'), 'failed');
  stage = 'tampered-token';
  const bad = await request(path + 'bad');
  assert.equal(new URL(bad.headers.get('location')).searchParams.get('verification'), 'failed');
  assert.equal(first.headers.get('referrer-policy'), 'no-referrer');
  assert.match(first.headers.get('cache-control'), /no-store/);
  await writeFile(`${folder}/recovery-replay.json`, JSON.stringify({ checkedAt: new Date().toISOString(), oneUsePassed: true, tamperRejected: true, passwordChanged: false, emailDeliveryTest: false }));
  console.log('PASS: recovery first use, replay rejection, tamper rejection, no-store and no-referrer. Password unchanged. Provider-generated test token; not an email-delivery test.');
} catch { console.error('Recovery check stopped at', stage, '; no credentials or recovery links displayed.'); process.exitCode = 1; }
finally { if (cookie) await request('/api/seller/auth', cookie, { action: 'logout' }); }
