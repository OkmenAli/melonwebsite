import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base = 'https://www.themelon.app';
let cookie = '', stage = 'configuration';
async function request(path, method = 'GET', body) {
  return fetch(base + path, { method, redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
}
try {
  const password = (await readFile('.env.waitlist-admin-password.local', 'utf8')).trim();
  stage = 'old-email-denial';
  assert.equal((await request('/api/admin/marketplace-waitlist/session', 'POST', { email: 'support@melon.app', password })).status, 401);
  stage = 'correct-email-login';
  const login = await request('/api/admin/marketplace-waitlist/session', 'POST', { email: 'support@themelon.app', password });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  assert.ok(cookie.includes('__Host-melon-waitlist-admin='));
  stage = 'admin-access-and-export';
  assert.equal((await request('/api/admin/marketplace-waitlist')).status, 200);
  assert.equal((await request('/api/admin/marketplace-waitlist/export')).status, 200);
  stage = 'public-site-unchanged';
  assert.equal((await request('/')).status, 200);
  assert.equal((await request('/marketplace')).status, 200);
  for (const path of ['/seller/register', '/api/checkout', '/api/stripe', '/api/demo/reset']) assert.equal((await request(path)).status, 404);
  assert.equal((await request('/api/marketplace-waitlist')).status, 200);
  stage = 'logout';
  assert.equal((await request('/api/admin/marketplace-waitlist/session', 'DELETE')).status, 200);
  assert.equal((await request('/api/admin/marketplace-waitlist')).status, 401);
  cookie = '';
  console.log('PASS: corrected email accepts unchanged password, old email rejected, admin and CSV work, logout works, public pages and waitlist available, seller release/checkout/payments/demo remain disabled.');
} catch (error) { console.error('Live verification stopped at', stage, 'status', typeof error.actual === 'number' ? error.actual : 'not available', '; no credentials or customer information displayed.'); process.exitCode = 1; }
finally { if (cookie) await request('/api/admin/marketplace-waitlist/session', 'DELETE'); }
