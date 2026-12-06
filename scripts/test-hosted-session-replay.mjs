import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
const folder = '.migration-private/marketplace-release-testing';
const base = 'https://melonwebsite-lm2s3hewk-okmenalis-projects.vercel.app';
let stage = 'configuration';
try {
  const account = JSON.parse(await readFile(`${folder}/auth-accounts.json`, 'utf8')).find(a => a.label === 'b');
  assert.equal(account.email, 'support+marketplace-test-b@themelon.app');
  const bypass = (await readFile(`${folder}/bypass.txt`, 'utf8')).trim();
  const request = (path, cookie = '', body) => fetch(base + path, {
    method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(30000),
    headers: { Origin: base, 'Content-Type': 'application/json', Cookie: cookie, 'x-vercel-protection-bypass': bypass },
    body: body ? JSON.stringify(body) : undefined,
  });
  stage = 'login';
  const login = await request('/api/seller/auth', '', { action: 'login', email: account.email, password: account.password, website: '' });
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  assert.ok(cookie);
  stage = 'owner-access';
  assert.equal((await request('/api/seller/catalog', cookie)).status, 200);
  stage = 'seller-admin-denial';
  assert.equal((await request('/api/admin/catalog', cookie)).status, 401);
  stage = 'logout';
  assert.equal((await request('/api/seller/auth', cookie, { action: 'logout' })).status, 200);
  stage = 'anonymous-after-logout';
  assert.equal((await request('/api/seller/catalog')).status, 401);
  stage = 'copied-session-after-logout';
  const status = (await request('/api/seller/catalog', cookie)).status;
  await writeFile(`${folder}/session-replay.json`, JSON.stringify({ checkedAt: new Date().toISOString(), copiedSessionStatus: status, base }));
  assert.equal(status, 401);
  console.log('PASS: owner access, admin denial, logout and copied-session rejection. Password unchanged.');
} catch (e) {
  console.error('Session check stopped at', stage, 'status', typeof e.actual === 'number' ? e.actual : 'not available');
  process.exitCode = 1;
}
