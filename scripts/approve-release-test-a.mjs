import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
const base = 'https://melonwebsite-lm2s3hewk-okmenalis-projects.vercel.app';
const folder = '.migration-private/marketplace-release-testing';
let cookie = '', bypass;
async function request(path, method = 'GET', body) {
  const r = await fetch(base + path, { method, redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json', 'x-vercel-protection-bypass': bypass }, body: body ? JSON.stringify(body) : undefined });
  return { r, data: await r.json() };
}
try {
  const env = parseEnv(await readFile('.env.migration.local', 'utf8'));
  bypass = (await readFile(`${folder}/bypass.txt`, 'utf8')).trim();
  const account = JSON.parse(await readFile(`${folder}/auth-accounts.json`, 'utf8')).find(a => a.label === 'a');
  const login = await request('/api/admin/marketplace-waitlist/session', 'POST', { email: env.WAITLIST_ADMIN_EMAIL, password: (await readFile('.env.waitlist-admin-password.local', 'utf8')).trim() });
  assert.equal(login.r.status, 200);
  cookie = login.r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const path = '/api/admin/marketplace?q=RELEASE%20TEST%20A';
  const listing = await request(path);
  assert.equal(listing.r.status, 200);
  assert.equal(listing.data.applications.length, 1);
  const a = listing.data.applications[0];
  assert.equal(a.user_id, account.id);
  assert.equal(a.details.businessName, 'RELEASE TEST A - NOT A REAL BUSINESS');
  assert.equal(a.details.email, 'support+marketplace@themelon.app');
  assert.ok(a.consent_at);
  if (a.status !== 'approved') {
    assert.equal(a.status, 'submitted');
    assert.equal((await request('/api/admin/marketplace', 'POST', { action: 'review', id: a.id, version: a.version, status: 'approved', note: 'Controlled release isolation test only.' })).r.status, 200);
  }
  const after = await request(path);
  assert.equal(after.data.applications[0].status, 'approved');
  assert.ok(after.data.settings.every(s => !s.launch_at && !s.pricing_approved));
  await writeFile(`${folder}/first-seller-approval.json`, JSON.stringify({ checkedAt: new Date().toISOString(), applicationId: a.id, approved: true, countdownDisabled: true }));
  console.log('PASS: exact consented test A application approved through authenticated admin API; commercial launch remains disabled.');
} catch { console.error('Test approval stopped safely; no account details or credentials displayed.'); process.exitCode = 1; }
finally { if (cookie) await request('/api/admin/marketplace-waitlist/session', 'DELETE'); }
